// Minimal client for any OpenAI-compatible chat API (Agnes, Gemini, Groq,
// OpenRouter, a self-hosted open model ...). Plain fetch, no SDK, so the
// provider can be swapped by changing three settings.

import type { ChatMessage } from './ai';

export interface LlmConfig {
  /** e.g. https://apihub.agnes-ai.com/v1 */
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs?: number;
  /** Sends response_format: json_object. Not every provider supports it. */
  jsonMode?: boolean;
  temperature?: number;
}

export class LlmError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

export async function chatComplete(cfg: LlmConfig, messages: ChatMessage[], fetchImpl: typeof fetch = fetch): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs ?? 4000);
  try {
    const res = await fetchImpl(`${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: cfg.temperature ?? 0,
        ...(cfg.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new LlmError(`LLM HTTP ${res.status}: ${body.slice(0, 200)}`, res.status);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new LlmError('LLM reply has no message content');
    return content;
  } catch (err) {
    if (err instanceof LlmError) throw err;
    if ((err as Error)?.name === 'AbortError') throw new LlmError(`LLM timed out after ${cfg.timeoutMs ?? 4000} ms`);
    throw new LlmError(`LLM request failed: ${(err as Error)?.message ?? String(err)}`);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * AI whole-sentence scene picture: the OpenAI-compatible image-generation sibling of
 * chatComplete — a different endpoint and body shape, same config/error
 * conventions. Returns the raw parsed JSON for packages/core's
 * parseSceneGenOutput to validate, same split as chatComplete/parseJudgeOutput.
 */
export async function generateImage(cfg: LlmConfig, prompt: string, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs ?? 30_000);
  try {
    const res = await fetchImpl(`${cfg.baseUrl.replace(/\/+$/, '')}/images/generations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ model: cfg.model, prompt, n: 1, size: '512x512' }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new LlmError(`LLM HTTP ${res.status}: ${body.slice(0, 200)}`, res.status);
    }
    return await res.json();
  } catch (err) {
    if (err instanceof LlmError) throw err;
    if ((err as Error)?.name === 'AbortError') throw new LlmError(`LLM timed out after ${cfg.timeoutMs ?? 30_000} ms`);
    throw new LlmError(`LLM request failed: ${(err as Error)?.message ?? String(err)}`);
  } finally {
    clearTimeout(timer);
  }
}
