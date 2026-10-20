import { parseSnapOutput, type SnapResult } from '@pictoconnect/core';
import { hasCloudConsent } from '../consent';
import { serverUrl } from '../config';

/**
 * Tutor's live photo: sends one photo to the relay for the AI to label on the spot.
 * Returns null when the AI is off, too slow, or couldn't commit to a label —
 * same "better fewer pictures" rule as everywhere else: no AI available just means no
 * labeled photo, never a guess.
 */
export async function snapAndLabel(room: string, imageBase64: string): Promise<SnapResult | null> {
  if (!(await hasCloudConsent())) return null;
  try {
    const res = await fetchWithTimeout(
      `${serverUrl()}/api/snap`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room, imageBase64 }) },
      20000,
    );
    if (!res.ok) return null;
    const { raw } = (await res.json()) as { raw?: string };
    return raw ? parseSnapOutput(raw) : null;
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
