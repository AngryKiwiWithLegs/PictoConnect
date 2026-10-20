// Minimal client for any OpenAI-compatible speech-to-text API (Whisper-style
// `/audio/transcriptions`). Separate from llm.ts because a provider that does
// chat well (Agnes) may not offer this endpoint at all — the tutor picks
// whichever provider actually supports it via PICTOCONNECT_STT_*.
import { writeFile } from 'node:fs/promises';
import { LlmError } from '@pictoconnect/core';

export interface TranscribeConfig {
  /** e.g. https://api.groq.com/openai/v1 */
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs?: number;
}

export async function transcribeAudio(
  cfg: TranscribeConfig,
  audio: { base64: string; mimeType: string },
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs ?? 8000);
  try {
    const bytes = Buffer.from(audio.base64, 'base64');
    // TEMP DEBUG: dump every clip so we can inspect why Groq rejects some of
    // them. Remove once the mic feature is confirmed working.
    if (process.env.PICTOCONNECT_DEBUG_AUDIO_DIR) {
      const path = `${process.env.PICTOCONNECT_DEBUG_AUDIO_DIR}/clip-${Date.now()}.m4a`;
      void writeFile(path, bytes).catch(() => {});
    }
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: audio.mimeType || 'audio/m4a' }), 'utterance.m4a');
    form.append('model', cfg.model);
    // PictoConnect only ever shows English + pictures (see the README's "Rules that
    // must not be broken"), so don't let Whisper auto-detect and transcribe in
    // whatever language it guesses — pin it to English.
    form.append('language', 'en');
    const res = await fetchImpl(`${cfg.baseUrl.replace(/\/+$/, '')}/audio/transcriptions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${cfg.apiKey}` },
      body: form,
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new LlmError(`Transcription HTTP ${res.status}: ${body.slice(0, 200)}`, res.status);
    }
    const data = (await res.json()) as { text?: unknown };
    if (typeof data.text !== 'string') throw new LlmError('Transcription reply has no text');
    return data.text;
  } catch (err) {
    if (err instanceof LlmError) throw err;
    if ((err as Error)?.name === 'AbortError') throw new LlmError(`Transcription timed out after ${cfg.timeoutMs ?? 8000} ms`);
    throw new LlmError(`Transcription request failed: ${(err as Error)?.message ?? String(err)}`);
  } finally {
    clearTimeout(timer);
  }
}
