import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import type { LlmConfig } from '@briladder/core';
import { startServer } from './server';
import type { TranscribeConfig } from './transcribe';

const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;
const apiKey = env.BRILADDER_AI_API_KEY?.trim() ?? '';
const llm: LlmConfig | null = apiKey
  ? {
      baseUrl: env.BRILADDER_AI_BASE_URL || 'https://apihub.agnes-ai.com/v1',
      model: env.BRILADDER_AI_MODEL || 'agnes-3.0-flash',
      apiKey,
      // 8 s, not the 4 s the slow layer nominally wants: measured against
      // Agnes, the first call of a session pays a cold-connection cost of
      // around 5 s and every later one lands in well under 1 s. At 4 s the
      // only sentence that ever lost its AI pass was the first one — the
      // idiom check, the one most likely to be wrong and most likely to be
      // the sentence someone is testing with. The fast layer has already put
      // a picture up, so waiting longer costs nothing on screen.
      timeoutMs: Number(env.BRILADDER_AI_TIMEOUT_MS) || 8000,
      jsonMode: env.BRILADDER_AI_JSON_MODE === 'true',
    }
  : null;

// Separate from the chat model above: a chat-capable provider (Agnes) may not
// offer a Whisper-style endpoint at all, so this only turns on once a model
// name is explicitly set, even if BRILADDER_AI_API_KEY is already present.
const sttModel = env.BRILADDER_STT_MODEL?.trim() ?? '';
const sttKey = env.BRILADDER_STT_API_KEY?.trim() || apiKey;
const stt: TranscribeConfig | null =
  sttModel && sttKey
    ? {
        baseUrl: env.BRILADDER_STT_BASE_URL || env.BRILADDER_AI_BASE_URL || 'https://apihub.agnes-ai.com/v1',
        model: sttModel,
        apiKey: sttKey,
        timeoutMs: Number(env.BRILADDER_STT_TIMEOUT_MS) || 8000,
      }
    : null;

// AI whole-sentence scene picture (user feedback "I want the picture to show the entire
// sentence"): same opt-in-by-model-name pattern as STT above — a chat
// provider may not offer image generation, so this only turns on once a
// model is explicitly set, even with BRILADDER_AI_API_KEY already present.
const imagegenModel = env.BRILADDER_IMAGEGEN_MODEL?.trim() ?? '';
const imagegenKey = env.BRILADDER_IMAGEGEN_API_KEY?.trim() || apiKey;
const imagegen: LlmConfig | null =
  imagegenModel && imagegenKey
    ? {
        baseUrl: env.BRILADDER_IMAGEGEN_BASE_URL || env.BRILADDER_AI_BASE_URL || 'https://apihub.agnes-ai.com/v1',
        model: imagegenModel,
        apiKey: imagegenKey,
        timeoutMs: Number(env.BRILADDER_IMAGEGEN_TIMEOUT_MS) || 30_000,
      }
    : null;

const { port } = await startServer({ port: Number(env.PORT) || 8787, llm, stt, imagegen });

const lan = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i && i.family === 'IPv4' && !i.internal)
  .map((i) => `http://${i!.address}:${port}`);
console.log(`Briladder server on port ${port}`);
if (lan.length) console.log(`  phones on the same Wi-Fi: ${lan.join('  ')}`);
console.log(llm ? `  AI layer: ${llm.model} @ ${llm.baseUrl}` : '  AI layer: off (no BRILADDER_AI_API_KEY), rules only');
console.log(stt ? `  speech-to-text: ${stt.model} @ ${stt.baseUrl}` : '  speech-to-text: off (set BRILADDER_STT_MODEL to enable), keyboard mic only');
console.log(imagegen ? `  scene generation: ${imagegen.model} @ ${imagegen.baseUrl}` : '  scene generation: off (set BRILADDER_IMAGEGEN_MODEL to enable)');
