import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import type { LlmConfig } from '@briladder/core';
import { startServer } from './server';

const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;
const apiKey = env.BRILADDER_AI_API_KEY?.trim() ?? '';
const llm: LlmConfig | null = apiKey
  ? {
      baseUrl: env.BRILADDER_AI_BASE_URL || 'https://apihub.agnes-ai.com/v1',
      model: env.BRILADDER_AI_MODEL || 'agnes-3.0-flash',
      apiKey,
      timeoutMs: Number(env.BRILADDER_AI_TIMEOUT_MS) || 4000,
      jsonMode: env.BRILADDER_AI_JSON_MODE === 'true',
    }
  : null;

const { port } = await startServer({ port: Number(env.PORT) || 8787, llm });

const lan = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i && i.family === 'IPv4' && !i.internal)
  .map((i) => `http://${i!.address}:${port}`);
console.log(`Briladder server on port ${port}`);
if (lan.length) console.log(`  phones on the same Wi-Fi: ${lan.join('  ')}`);
console.log(llm ? `  AI layer: ${llm.model} @ ${llm.baseUrl}` : '  AI layer: off (no BRILADDER_AI_API_KEY), rules only');
