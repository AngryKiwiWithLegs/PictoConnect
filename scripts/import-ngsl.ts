// Preset base: core everyday-English words (the plan: "a small, carefully chosen preset base (a core word-and-picture pack)"):
// imports the New General Service List — 2,8xx headwords that cover ~92% of
// everyday English — and gives every word a picture WHERE ONE HONESTLY
// EXISTS.
//
//   npm run pack:ngsl           match words to pictures and write the pack
//   npm run pack:ngsl -- --dry  first 2 batches only, prints and writes nothing
//
// Why the AI does the matching: string-matching word to icon name produces
// confident nonsense ("water" -> non-potable-water, "way" -> milky-way),
// and a wrong picture teaches a wrong meaning — the plan's "better fewer pictures than
// wrong ones". The chat model is asked to pick an icon ONLY when it clearly shows
// the word, and to answer null otherwise; it refuses abstract words
// (idea, problem, government) on its own. Its answer is never trusted
// blindly: every icon name it returns must exist in the real Fluent Emoji
// set or it is dropped, same validation rule as the AI judge layer.
//
// Words with no honest picture are not padded with a bad one — they go to
// content/wordlists/ngsl-gaps.json, which is the missing-picture list the plan asks for
// and the input for AI scene generation later.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { chatComplete, isFunctionWord, type Asset, type Concept, type ContentPack, type LlmConfig } from '../packages/core/src/index';
import { estimateClb } from '../packages/core/src/clb';
import { estimateTasks } from '../packages/core/src/taskTags';

const require_ = createRequire(import.meta.url);
const ROOT = join(import.meta.dirname, '..');

const envFile = new URL('../apps/server/.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const DRY = process.argv.includes('--dry');
const BATCH = 40;
const CONCEPTS: Concept[] = ['object', 'place', 'person', 'body', 'action', 'feeling', 'other'];

const apiKey = process.env.PICTOCONNECT_AI_API_KEY?.trim() ?? '';
if (!apiKey) {
  console.error('PICTOCONNECT_AI_API_KEY is required (apps/server/.env) — the matching is done by the chat model.');
  process.exit(1);
}
const llm: LlmConfig = {
  baseUrl: process.env.PICTOCONNECT_AI_BASE_URL || 'https://apihub.agnes-ai.com/v1',
  model: process.env.PICTOCONNECT_AI_MODEL || 'agnes-3.0-flash',
  apiKey,
  timeoutMs: 60_000,
};

// ---------------------------------------------------------------- icons ---
const emoji = require_('@iconify-json/fluent-emoji-flat/icons.json') as {
  width?: number;
  height?: number;
  icons: Record<string, { body: string; width?: number; height?: number }>;
};
const allIcons = Object.keys(emoji.icons);
// Skin-tone and direction variants are duplicates; flags, keycaps and UI
// buttons are not vocabulary pictures.
const VARIANT = /-(light|medium|medium-light|medium-dark|dark)$|facing-right/;
const NOT_VOCAB = /^(flag-|regional-indicator|keycap|letter-|digit-|input-|japanese-|chart-|clock-|squared|button|arrow)|button$|-selector$/;
const catalogue = allIcons.filter((n) => !VARIANT.test(n) && !n.startsWith('flag-') && !NOT_VOCAB.test(n));

function svgFor(name: string): string {
  const icon = emoji.icons[name]!;
  const w = icon.width ?? emoji.width ?? 32;
  const h = icon.height ?? emoji.height ?? 32;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${icon.body}</svg>`;
}

// ---------------------------------------------------------------- words ---
const listPath = join(ROOT, 'content', 'wordlists', 'ngsl.json');
if (!existsSync(listPath)) {
  console.error(`missing ${listPath} — see content/wordlists/README.md`);
  process.exit(1);
}
const { words } = JSON.parse(readFileSync(listPath, 'utf8')) as { words: string[] };
// Function words are never pictured (the plan's rule 4: function words aren't highlighted; they're picked up naturally through repetition).
const candidates = words.filter((w) => w.length > 1 && !isFunctionWord(w));

const SYSTEM = `You map English vocabulary words to an icon from a fixed catalogue, for a picture-based app that teaches English to people who cannot read it yet.
Rules:
- Pick an icon ONLY if it clearly and unambiguously shows what the word means to a learner. A wrong or misleading picture is far worse than no picture: when in doubt, return null.
- Abstract words (idea, problem, government, important) almost never have a good icon. Return null for them.
- Never pick an icon whose meaning is the opposite or a negation of the word (e.g. do not use a 'non-potable-water' icon for 'water').
- concept must be one of: object, place, person, body, action, feeling, other.
- scene is one short tag like food, home, school, work, clinic, shopping, transport, weather, people, animals, clothes, time, emergency, sports — or null.
Output ONLY a JSON array, one entry per word given, in the same order: [{"word":"...","icon":"exact-catalogue-name-or-null","concept":"...","scene":"..."}]`;

interface Pick {
  word: string;
  icon: string | null;
  concept: Concept;
  scene: string | null;
}

/**
 * packages/core's extractJson looks for a JSON *object* (the judge layer's
 * shape) and so can't read the array this prompt asks for. This is also
 * deliberately salvaging: if a long reply gets cut off mid-array, the
 * complete objects before the cut are still worth keeping rather than
 * throwing the whole batch away.
 */
function extractJsonArray(raw: string): Pick[] {
  const text = raw.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/g, '');
  const start = text.indexOf('[');
  if (start >= 0) {
    const end = text.lastIndexOf(']');
    if (end > start) {
      try {
        const whole = JSON.parse(text.slice(start, end + 1));
        if (Array.isArray(whole)) return whole as Pick[];
      } catch {
        // fall through to per-object salvage
      }
    }
  }
  const out: Pick[] = [];
  for (const m of text.matchAll(/\{[^{}]*\}/g)) {
    try {
      out.push(JSON.parse(m[0]) as Pick);
    } catch {
      // skip the broken one
    }
  }
  return out;
}

async function matchBatch(batch: string[], attempt = 0): Promise<Pick[]> {
  try {
    const raw = await chatComplete(llm, [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: `CATALOGUE:\n${catalogue.join(', ')}\n\nWORDS:\n${batch.join(', ')}` },
    ]);
    const parsed = extractJsonArray(raw);
    if (!parsed.length) throw new Error(`no usable JSON in reply: ${raw.slice(0, 120)}`);
    return parsed;
  } catch (err) {
    if (attempt >= 3) {
      console.warn(`  batch failed after ${attempt} retries, skipping: ${(err as Error).message.slice(0, 100)}`);
      return [];
    }
    const wait = 2000 * 2 ** attempt;
    console.warn(`  retry in ${wait}ms (${(err as Error).message.slice(0, 80)})`);
    await new Promise((r) => setTimeout(r, wait));
    return matchBatch(batch, attempt + 1);
  }
}

// ----------------------------------------------------------------- main ---
const byIcon = new Map<string, { icon: string; words: string[]; concept: Concept; scene: string | null }>();
const gaps: string[] = [];
let rejected = 0;

// A full pass is ~70 calls over half an hour; cache each batch so a rate
// limit or a dropped connection costs one batch, not the whole run.
const cachePath = join(ROOT, 'content', 'wordlists', '.ngsl-cache.json');
const cache: Record<string, Pick> = existsSync(cachePath) && !DRY ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};
const cachedCount = Object.keys(cache).length;

const batches: string[][] = [];
for (let i = 0; i < candidates.length; i += BATCH) batches.push(candidates.slice(i, i + BATCH));
const todo = DRY ? batches.slice(0, 2) : batches;
console.log(
  `${candidates.length} picturable candidates (of ${words.length} words) in ${todo.length} batches of ${BATCH}` +
    (cachedCount ? ` — resuming, ${cachedCount} already matched` : ''),
);

for (const [i, batch] of todo.entries()) {
  const missing = batch.filter((w) => !(w in cache));
  const picks = missing.length ? await matchBatch(missing) : [];
  for (const p of picks) {
    const w = String(p?.word ?? '').trim().toLowerCase();
    if (w && batch.includes(w)) cache[w] = p;
  }
  if (!DRY && missing.length) writeFileSync(cachePath, JSON.stringify(cache));
  // Replay the whole batch from cache so a resumed run rebuilds everything.
  const fromCache = batch.filter((w) => w in cache).map((w) => cache[w]!);
  const seen = new Set<string>();
  for (const p of fromCache) {
    const word = String(p?.word ?? '').trim().toLowerCase();
    if (!word || !batch.includes(word) || seen.has(word)) continue;
    seen.add(word);
    const icon = typeof p.icon === 'string' ? p.icon.trim() : '';
    // Never trust the model's icon name: it must be a real icon we have.
    if (!icon || !emoji.icons[icon]) {
      if (icon) rejected++;
      gaps.push(word);
      continue;
    }
    const concept = CONCEPTS.includes(p.concept) ? p.concept : 'other';
    const scene = typeof p.scene === 'string' && p.scene.trim() && p.scene !== 'null' ? p.scene.trim().toLowerCase() : null;
    const existing = byIcon.get(icon);
    // Two words can legitimately share one picture (cup / drink); merge them
    // into that asset's word list the way the dev pack already does.
    if (existing) existing.words.push(word);
    else byIcon.set(icon, { icon, words: [word], concept, scene });
  }
  // Words the model silently dropped from the batch are gaps too.
  for (const w of batch) if (!seen.has(w)) gaps.push(w);
  const done = [...byIcon.values()].reduce((n, a) => n + a.words.length, 0);
  console.log(`  batch ${i + 1}/${todo.length}: ${done} words pictured, ${gaps.length} gaps`);
  // Only pace real calls; a resumed run replays cached batches at full speed.
  if (missing.length && i < todo.length - 1) await new Promise((r) => setTimeout(r, 1200));
}

const assets: Asset[] = [...byIcon.values()].map(({ icon, words: ws, concept, scene }) => {
  const label = ws[0]!;
  const scenes = scene ? [scene] : [];
  return {
    id: `ngsl-${icon}`,
    kind: 'image',
    label,
    words: [...new Set(ws)],
    concept,
    ...(concept === 'action' ? { actions: [...new Set(ws)] } : {}),
    scenes,
    targets: [{ label, box: { x: 0.06, y: 0.06, w: 0.88, h: 0.88 } }],
    source: {
      origin: 'Microsoft Fluent Emoji (flat), via @iconify-json/fluent-emoji-flat; word list: New General Service List (CC BY-SA 4.0)',
      license: 'MIT (pictures) / CC BY-SA 4.0 (word list)',
      author: 'Microsoft Corporation; Browne, Culligan & Phillips',
    },
    styleVersion: 'dev-fluent-flat',
    // Machine-matched, not human-checked: review is a person's job (the plan's intake pipeline).
    review: 'pending',
    svg: svgFor(icon),
    clb: estimateClb({ label, concept, scenes }),
    tasks: estimateTasks(scenes),
  };
});

const pictured = assets.reduce((n, a) => n + a.words.length, 0);
console.log(`\n${pictured} words pictured across ${assets.length} pictures; ${gaps.length} words have no honest picture; ${rejected} invented icon names rejected`);

if (DRY) {
  console.log('\n--dry: nothing written. Sample:');
  for (const a of assets.slice(0, 30)) console.log(`  ${a.words.join('/')} -> ${a.id.replace('ngsl-', '')} [${a.concept}${a.scenes[0] ? '/' + a.scenes[0] : ''}]`);
  process.exit(0);
}

const pack: ContentPack = {
  id: 'ngsl-core',
  version: '1.0.0',
  name: 'Everyday English core (NGSL)',
  note: `${pictured} of the ${words.length} New General Service List headwords, matched to Fluent Emoji pictures by the AI layer and not yet checked by a person. Words with no honest picture are listed in content/wordlists/ngsl-gaps.json.`,
  assets,
};
const outDir = join(ROOT, 'content', 'packs', 'ngsl-core');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'pack.json'), JSON.stringify(pack) + '\n');
writeFileSync(join(ROOT, 'content', 'wordlists', 'ngsl-gaps.json'), JSON.stringify({ note: 'NGSL words with no honest picture yet — the missing-picture list.', words: [...new Set(gaps)].sort() }, null, 2) + '\n');
console.log(`wrote ${join(outDir, 'pack.json')}`);
console.log(`wrote content/wordlists/ngsl-gaps.json (${new Set(gaps).size} words)`);
