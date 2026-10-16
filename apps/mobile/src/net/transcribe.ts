import { hasCloudConsent } from '../consent';
import { serverUrl } from '../config';

/** Whether the relay has a speech-to-text model configured AND cloud consent has been granted. */
export async function sttAvailable(): Promise<boolean> {
  if (!(await hasCloudConsent())) return false;
  try {
    const res = await fetchWithTimeout(`${serverUrl()}/health`, {}, 3000);
    return !!((await res.json()) as { stt?: boolean }).stt;
  } catch {
    return false;
  }
}

/** Reads a local recording into base64 without any extra native module. */
function fileToBase64(uri: string): Promise<string> {
  return fetch(uri)
    .then((r) => r.blob())
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('could not read the recording'));
          reader.onload = () => {
            const result = reader.result;
            const base64 = typeof result === 'string' ? result.split(',')[1] : undefined;
            if (base64) resolve(base64);
            else reject(new Error('empty recording'));
          };
          reader.readAsDataURL(blob);
        }),
    );
}

/**
 * Sends a short recording to the relay for transcription. Returns the
 * recognized sentence, or null if the AI layer is off, slow or failed — the
 * tutor still has the keyboard mic as a fallback.
 */
export async function transcribe(room: string, uri: string): Promise<string | null> {
  if (!(await hasCloudConsent())) return null;
  try {
    const audioBase64 = await fileToBase64(uri);
    const res = await fetchWithTimeout(
      `${serverUrl()}/api/transcribe`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ room, audioBase64, mimeType: 'audio/m4a' }),
      },
      15000,
    );
    if (!res.ok) return null;
    const { text } = (await res.json()) as { text?: string };
    const trimmed = text?.trim();
    return trimmed || null;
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
