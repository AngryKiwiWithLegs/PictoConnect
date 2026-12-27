// Runs the test set through the bridge and prints the four numbers the design
// doc asks for: right highlight, over-highlighting, right picture, coverage.
//
//   npm run eval            rules only (fast layer), free and offline
//   npm run eval -- --ai    rules + AI judge, using PICTOCONNECT_AI_* from apps/server/.env
//
// Only these test sentences are sent to the model; never real session data.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import {
  applyJudge,
  buildIndex,
  buildJudgeMessages,
  CURATION,
  chatComplete,
  evaluateGate1,
  judgeByRules,
  judgeRequestFor,
  lexiconFromSnapshot,
  parseJudgeOutput,
  type ContentPack,
  type Frame,
  type LlmConfig,
  type MasteryState,
} from '../packages/core/src/index';

interface Case {
  id: string;
  sentence: string;
  lexicon?: Record<string, MasteryState>;
  highlight: string[];
  images: string[];
  note?: string;
}

const root = new URL('..', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');
// The same packs, in the same order, with the same corrections as the app
// (apps/mobile/src/content.ts). This used to load dev-core alone, which hid
// every wrong picture the three larger packs were showing people.
const packs = ['dev-core', 'ngsl-core', 'newcomer-core', 'icons-all'].map(
  (id) => JSON.parse(read(`content/packs/${id}/pack.json`)) as ContentPack,
);
const { cases } = JSON.parse(read('eval/sentences.json')) as { cases: Case[] };
const index = buildIndex(packs, CURATION);

const useAi = process.argv.includes('--ai');
const envFile = new URL('apps/server/.env', root);
if (existsSync(envFile)) process.loadEnvFile(envFile);
const llm: LlmConfig | null = useAi
  ? {
      baseUrl: process.env.PICTOCONNECT_AI_BASE_URL || 'https://apihub.agnes-ai.com/v1',
      model: process.env.PICTOCONNECT_AI_MODEL || 'agnes-3.0-flash',
      apiKey: process.env.PICTOCONNECT_AI_API_KEY ?? '',
      timeoutMs: Number(process.env.PICTOCONNECT_AI_TIMEOUT_MS) || 15000,
      jsonMode: process.env.PICTOCONNECT_AI_JSON_MODE === 'true',
    }
  : null;
if (llm && !llm.apiKey) {
  console.error('--ai needs PICTOCONNECT_AI_API_KEY (apps/server/.env or environment)');
  process.exit(1);
}

interface Row {
  id: string;
  sentence: string;
  highlightOk: boolean;
  overHighlight: boolean;
  imageOk: boolean;
  wrongPicture: boolean;
  got: { highlight: string[]; image: string | null; source: Frame['source'] };
  ms?: number;
  aiError?: string;
}

const rows: Row[] = [];
for (const c of cases) {
  const lexicon = lexiconFromSnapshot(c.lexicon ?? {});
  let frame = judgeByRules({ utteranceId: c.id, sentence: c.sentence, lexicon, index });
  let ms: number | undefined;
  let aiError: string | undefined;
  if (llm) {
    const req = judgeRequestFor(frame, [], lexicon, index);
    const started = Date.now();
    try {
      const raw = await chatComplete(llm, buildJudgeMessages(req));
      ms = Date.now() - started;
      const parsed = parseJudgeOutput(raw, req, index);
      if (parsed) frame = applyJudge(frame, parsed, lexicon, index);
      else aiError = `invalid: ${raw.slice(0, 120)}`;
    } catch (err) {
      ms = Date.now() - started;
      aiError = (err as Error).message;
    }
  }
  const h = frame.highlight;
  rows.push({
    id: c.id,
    sentence: c.sentence,
    highlightOk: c.highlight.length === 0 ? h.length === 0 : h.length === 1 && c.highlight.includes(h[0]!),
    overHighlight: h.length > 1 || h.some((w) => !c.highlight.includes(w)),
    imageOk: c.images.length === 0 ? frame.assetId === null : frame.assetId !== null && c.images.includes(frame.assetId),
    wrongPicture: frame.assetId !== null && !c.images.includes(frame.assetId),
    got: { highlight: h, image: frame.assetId, source: frame.source },
    ms,
    aiError,
  });
}

const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '-');
const n = rows.length;
const shouldPicture = cases.filter((c) => c.images.length > 0).length;
const pictured = rows.filter((r, i) => cases[i]!.images.length > 0 && r.got.image !== null).length;

console.log(`\nPictoConnect eval: ${n} sentences, mode ${llm ? `rules + AI (${llm.model})` : 'rules only'}\n`);
for (const r of rows) {
  const mark = r.highlightOk && r.imageOk ? 'ok ' : 'XX ';
  if (mark === 'ok ' && !r.aiError) continue;
  console.log(`${mark}${r.id.padEnd(12)} ${JSON.stringify(r.sentence).padEnd(36)} -> highlight ${JSON.stringify(r.got.highlight)} image ${r.got.image}${r.aiError ? `  [AI: ${r.aiError}]` : ''}`);
}
console.log(`
  right highlight       ${pct(rows.filter((r) => r.highlightOk).length, n)}
  over-highlighting     ${pct(rows.filter((r) => r.overHighlight).length, n)}   (lower is better)
  right picture         ${pct(rows.filter((r) => r.imageOk).length, n)}
  wrong picture shown   ${pct(rows.filter((r) => r.wrongPicture).length, n)}   (worst error: teaches a wrong meaning)
  coverage              ${pct(pictured, shouldPicture)}   (sentences that should get a picture and got one)`);
const times = rows.map((r) => r.ms).filter((x): x is number => x !== undefined).sort((a, b) => a - b);
let p50: number | null = null;
if (times.length) {
  const q = (p: number) => times[Math.min(times.length - 1, Math.floor(p * times.length))]!;
  p50 = q(0.5);
  console.log(`  AI latency            p50 ${p50} ms, p90 ${q(0.9)} ms, max ${times.at(-1)} ms; failures ${rows.filter((r) => r.aiError).length}`);
}

// Gate 1, the Bridge is usable (roadmap.md "Two gates"): this script can only check the
// coverage/accuracy/latency legs itself; the 4th leg ("Didn't get it" trending down
// across real sessions) needs a real learner's own phone history, so it
// always reports unmet here — see MyData.tsx on-phone for that one.
const gate1 = evaluateGate1(
  { coverage: shouldPicture ? pictured / shouldPicture : 1, wrongPictureRate: n ? rows.filter((r) => r.wrongPicture).length / n : 0, aiLatencyP50Ms: p50 },
  null,
);
console.log(`\n  Gate 1 (Bridge usable): ${gate1.met ? 'MET' : 'not met'}`);
for (const check of gate1.checks) console.log(`    ${check.met ? '✓' : '✗'} ${check.label} — ${check.detail}`);

const outDir = new URL('eval/results/', root);
mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
writeFileSync(new URL(`${stamp}-${llm ? 'ai' : 'rules'}.json`, outDir), JSON.stringify({ mode: llm?.model ?? 'rules', rows }, null, 2));
