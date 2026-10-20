import { parseSketchOutput, type Stroke } from '@pictoconnect/core';
import { hasCloudConsent } from '../consent';
import { serverUrl } from '../config';

/**
 * AI sketch recognition: sends the shared canvas's own strokes to the relay so Agnes
 * can suggest words for the drawing. Returns null when the AI is off, too
 * slow, or had nothing confident to suggest — same "better fewer pictures" rule as
 * snapAndLabel: no AI available just means no suggestions, never a guess
 * presented as fact.
 */
export async function recognizeSketch(room: string, strokes: Stroke[]): Promise<string[] | null> {
  if (!(await hasCloudConsent())) return null;
  try {
    const res = await fetchWithTimeout(
      `${serverUrl()}/api/recognize-sketch`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room, strokes }) },
      20000,
    );
    if (!res.ok) return null;
    const { raw } = (await res.json()) as { raw?: string };
    if (!raw) return null;
    const words = parseSketchOutput(raw);
    return words && words.length ? words : null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
