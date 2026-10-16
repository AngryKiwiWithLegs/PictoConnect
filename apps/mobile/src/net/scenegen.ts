import { hasCloudConsent } from '../consent';
import { serverUrl } from '../config';

/** Whether the relay has an image-generation model configured AND cloud consent has been granted. */
export async function sceneGenAvailable(): Promise<boolean> {
  if (!(await hasCloudConsent())) return false;
  try {
    const res = await fetchWithTimeout(`${serverUrl()}/health`, {}, 3000);
    return !!((await res.json()) as { imagegen?: boolean }).imagegen;
  } catch {
    return false;
  }
}

/**
 * AI whole-sentence scene picture (user feedback "I want the picture to show the entire
 * sentence"): one opt-in call per sentence — a real illustration of the
 * whole sentence instead of a single-concept icon. Takes ~10s and costs
 * real money, so this is never automatic; a tutor presses a button for one
 * sentence at a time. Returns null when the feature is off, consent hasn't
 * been given, generation failed, or it timed out — same "better fewer pictures" fallback
 * shape as every other AI helper here: no result just means stick with the
 * icon picture, never a broken state.
 */
export async function generateScene(room: string, sentence: string): Promise<string | null> {
  if (!(await hasCloudConsent())) return null;
  try {
    const res = await fetchWithTimeout(
      `${serverUrl()}/api/generate-scene`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room, sentence }) },
      45000,
    );
    if (!res.ok) return null;
    const { url } = (await res.json()) as { url?: string | null };
    return url || null;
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
