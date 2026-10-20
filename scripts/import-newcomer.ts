/**
 * The words that need judgement, not just indexing.
 *
 * scripts/import-icons.ts fixed everything that could be fixed mechanically:
 * if a picture is literally named `basketball`, the word "basketball" now
 * finds it. What it could not fix is the other half of the gap — words with
 * no icon of their own that a human would still happily point at something
 * for. There is no `mother` icon, but a woman is obviously worth showing. No
 * `pain` icon, but a face with a bandage says it. No `pharmacy`, but a pill
 * does the job when you are standing on a street asking for one.
 *
 * The NGSL import refused all of these on purpose — its prompt says "a wrong
 * or misleading picture is far worse than no picture", which is right for a
 * frequency list full of abstractions (idea, government, consider). But it
 * also threw away the honest stand-ins, and those are exactly the words a
 * newcomer needs on day one. This pass asks for stand-ins explicitly, and
 * only over a list of concrete, high-need words where one is likely to exist.
 */
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  chatComplete,
  lemmaCandidates,
  type Asset,
  type Concept,
  type ContentPack,
  type LlmConfig,
} from '../packages/core/src/index';

const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');
const BATCH = 30;

const apiKey = (process.env.PICTOCONNECT_AI_API_KEY ?? '').trim();
if (!apiKey && !DRY) {
  console.error('set PICTOCONNECT_AI_API_KEY (see apps/server/.env)');
  process.exit(1);
}
const llm: LlmConfig = {
  baseUrl: process.env.PICTOCONNECT_AI_BASE_URL || 'https://apihub.agnes-ai.com/v1',
  model: process.env.PICTOCONNECT_AI_MODEL || 'agnes-3.0-flash',
  apiKey,
  timeoutMs: 60_000,
};

const require_ = createRequire(import.meta.url);
const emoji = require_('@iconify-json/fluent-emoji-flat/icons.json') as {
  width?: number;
  height?: number;
  icons: Record<string, { body: string; width?: number; height?: number }>;
};
const VARIANT = /-(light|medium|medium-light|medium-dark|dark)$|facing-right/;
const NOT_VOCAB =
  /^(flag-|regional-indicator|keycap|letter-|digit-|input-|japanese-|chart-|clock-|squared|button|arrow)|button$|-selector$/;
const catalogue = Object.keys(emoji.icons).filter((n) => !VARIANT.test(n) && !NOT_VOCAB.test(n));
const catalogueSet = new Set(catalogue);

function svgFor(name: string): string {
  const icon = emoji.icons[name]!;
  const w = icon.width ?? emoji.width ?? 32;
  const h = icon.height ?? emoji.height ?? 32;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${icon.body}</svg>`;
}

// Words that already resolve, in every form the matcher might reduce them to.
const covered = new Set<string>();
for (const dir of readdirSync('content/packs')) {
  // Not this pack's own previous output: read that back and every word it
  // already matched looks covered, so the rebuild empties itself.
  if (dir === 'newcomer-core') continue;
  let pack: ContentPack;
  try {
    pack = JSON.parse(readFileSync(`content/packs/${dir}/pack.json`, 'utf8')) as ContentPack;
  } catch {
    continue;
  }
  for (const a of pack.assets) {
    for (const w of [a.label, ...a.words]) {
      covered.add(w.toLowerCase());
      for (const f of lemmaCandidates(w.toLowerCase())) covered.add(f);
    }
  }
}
const isCovered = (w: string) => covered.has(w) || lemmaCandidates(w).some((f) => covered.has(f));

const listPath = join(ROOT, 'content', 'wordlists', 'newcomer.json');
const { groups } = JSON.parse(readFileSync(listPath, 'utf8')) as { groups: Record<string, string[]> };
const sceneOf = new Map<string, string>();
for (const [scene, words] of Object.entries(groups)) for (const w of words) sceneOf.set(w, scene);

const candidates = [...new Set(Object.values(groups).flat())].filter((w) => !isCovered(w));
console.log(
  `${sceneOf.size} newcomer words, ${sceneOf.size - candidates.length} already have a picture, ${candidates.length} to match`,
);

const SYSTEM = `You choose a picture for an English word, from a fixed catalogue of icon names, for an app that teaches English to adults who cannot read it yet. The picture is shown while a tutor says the word out loud and points at it.
These words are concrete, everyday things a newcomer needs in their first weeks. Unlike abstract vocabulary, almost all of them CAN be pictured, often by an honest stand-in rather than an exact match:
- "mother" has no icon of its own: "woman" is a good stand-in. "sister" -> "girl". "boss" -> "necktie" or "man-office-worker".
- "pain" -> a face showing pain or a bandage. "hungry"/"thirsty" -> a face plus the obvious object, pick the clearer one.
- "pharmacy" -> "pill". "subway" -> "metro". "homework" -> "notebook" or "memo". "library" -> "books".
Rules:
- Prefer an exact icon when one exists; otherwise pick the clearest honest stand-in a person would accept while pointing.
- Still return null when any choice would actively mislead - showing the opposite, a negation, or an unrelated object. A missing picture is better than a wrong one.
- Never pick a negated or prohibition icon (no-entry, non-potable-water) for a plain word.
- icon MUST be copied exactly from the catalogue. Do not invent names.
- concept: one of object, place, person, body, action, feeling, other.
Output ONLY a JSON array, one entry per word given, same order: [{"word":"...","icon":"exact-catalogue-name-or-null","concept":"..."}]`;

interface Pick {
  word: string;
  icon: string | null;
  concept: Concept;
}

function extractJsonArray(raw: string): Pick[] {
  const text = raw.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/g, '');
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start >= 0 && end > start) {
    try {
      const whole = JSON.parse(text.slice(start, end + 1));
      if (Array.isArray(whole)) return whole as Pick[];
    } catch {
      /* fall through to salvage */
    }
  }
  const out: Pick[] = [];
  for (const m of text.matchAll(/\{[^{}]*\}/g)) {
    try {
      out.push(JSON.parse(m[0]) as Pick);
    } catch {
      /* skip the broken one */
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
    if (!parsed.length) throw new Error(`no usable JSON: ${raw.slice(0, 120)}`);
    return parsed;
  } catch (err) {
    if (attempt >= 3) {
      console.warn(`  batch failed, skipping: ${(err as Error).message.slice(0, 100)}`);
      return [];
    }
    const wait = 2000 * 2 ** attempt;
    console.warn(`  retry in ${wait}ms (${(err as Error).message.slice(0, 80)})`);
    await new Promise((r) => setTimeout(r, wait));
    return matchBatch(batch, attempt + 1);
  }
}

const cachePath = join(ROOT, 'content', 'wordlists', '.newcomer-cache.json');
const cache: Record<string, Pick> =
  existsSync(cachePath) && !DRY ? (JSON.parse(readFileSync(cachePath, 'utf8')) as Record<string, Pick>) : {};

const batches: string[][] = [];
for (let i = 0; i < candidates.length; i += BATCH) batches.push(candidates.slice(i, i + BATCH));

for (const [i, batch] of batches.entries()) {
  const missing = batch.filter((w) => !(w in cache));
  if (!missing.length) continue;
  console.log(`batch ${i + 1}/${batches.length} (${missing.length} words)`);
  for (const p of await matchBatch(missing)) {
    const w = typeof p?.word === 'string' ? p.word.toLowerCase().trim() : '';
    if (w && batch.includes(w)) cache[w] = p;
  }
  if (!DRY) writeFileSync(cachePath, JSON.stringify(cache));
}

/**
 * Second pass: judge each pairing as a critic, not as its author.
 *
 * Asking one prompt to be both generous ("find a stand-in") and strict ("never
 * mislead") gets the generous half. The first pass duly offered an anatomical
 * heart for both "stomach" and "throat", a face blowing a kiss for "skin", an
 * elevator for "stairs" and a map of Japan for "directions" — each of which
 * would teach a learner something false. A separate pass that only has to say
 * keep-or-drop, shown the pairing without the reasoning that produced it,
 * catches these. The app's own rule holds: no picture beats a wrong one.
 */
const VERIFY_SYSTEM = `You check picture-to-word pairings for an app that teaches English to adults who cannot read yet. The learner sees ONLY the picture while the tutor says the word.
For each pairing, answer "keep" or "drop".
- keep: a learner shown this picture would arrive at this word, or close enough to be useful. An honest stand-in is fine (woman for "mother", pill for "pharmacy", books for "library").
- drop: the picture shows a DIFFERENT thing — the wrong body part (a heart for "throat"), an opposite or near-opposite (an elevator for "stairs"), an unrelated object (a sponge for "laundry", a face blowing a kiss for "skin"), or something so broad it could mean fifty things (a cityscape for "crosswalk").
Judge only whether the picture points at the right thing. Do NOT drop a pairing for being merely general or indirect: these two people are standing in front of each other and one of them is pointing, so a pill for "pharmacy", a notebook for "homework", gloves for "mittens", a necktie for "boss" and a wastebasket for "garbage" all do their job. Those are keeps.
The bar is "would this mislead?", not "is this perfect?". A wrong picture teaches a falsehood that is hard to undo — but a dropped good one leaves a person unable to ask for their medicine.
Output ONLY a JSON array, same order: [{"word":"...","verdict":"keep"|"drop"}]`;

interface Verdict {
  word: string;
  verdict: string;
}

const verifyPath = join(ROOT, 'content', 'wordlists', '.newcomer-verify.json');
const verdicts: Record<string, string> =
  existsSync(verifyPath) && !DRY ? (JSON.parse(readFileSync(verifyPath, 'utf8')) as Record<string, string>) : {};

const pairs = candidates
  .filter((w) => cache[w]?.icon && catalogueSet.has(cache[w]!.icon!))
  .map((w) => ({ word: w, icon: cache[w]!.icon! }));
const toVerify = pairs.filter((p) => !(p.word in verdicts));

for (let i = 0; i < toVerify.length; i += BATCH) {
  const batch = toVerify.slice(i, i + BATCH);
  console.log(`verify ${i + 1}-${i + batch.length} of ${toVerify.length}`);
  const lines = batch.map((p) => `${p.word} -> picture of "${p.icon.replace(/-/g, ' ')}"`).join('\n');
  let raw = '';
  try {
    raw = await chatComplete(llm, [
      { role: 'system', content: VERIFY_SYSTEM },
      { role: 'user', content: lines },
    ]);
  } catch (err) {
    console.warn(`  verify batch failed, keeping as-is: ${(err as Error).message.slice(0, 80)}`);
    continue;
  }
  for (const v of extractJsonArray(raw) as unknown as Verdict[]) {
    const w = typeof v?.word === 'string' ? v.word.toLowerCase().trim() : '';
    if (w && batch.some((p) => p.word === w)) verdicts[w] = String(v.verdict ?? '').toLowerCase();
  }
  if (!DRY) writeFileSync(verifyPath, JSON.stringify(verdicts));
}

// Group by icon so one picture carries all the words that chose it.
const byIcon = new Map<string, { icon: string; words: string[]; concept: Concept }>();
const gaps: string[] = [];
let hallucinated = 0;
let dropped = 0;
for (const w of candidates) {
  const p = cache[w];
  // Validate against the real catalogue: a name the model invented is the one
  // failure mode that would ship a broken picture rather than a wrong one.
  if (!p?.icon || !catalogueSet.has(p.icon)) {
    if (p?.icon) hallucinated += 1;
    gaps.push(w);
    continue;
  }
  if (verdicts[w] === 'drop') {
    dropped += 1;
    gaps.push(w);
    continue;
  }
  const entry = byIcon.get(p.icon) ?? { icon: p.icon, words: [], concept: p.concept ?? 'object' };
  entry.words.push(w);
  byIcon.set(p.icon, entry);
}

const CONCEPTS: Concept[] = ['object', 'place', 'person', 'body', 'action', 'feeling', 'other'];
const assets: Asset[] = [...byIcon.values()].map((e) => {
  const label = e.words[0]!;
  const concept = CONCEPTS.includes(e.concept) ? e.concept : 'object';
  return {
    id: `new-${e.icon}`,
    kind: 'image',
    label,
    words: e.words,
    concept,
    actions: concept === 'action' ? e.words : [],
    scenes: [...new Set(e.words.map((w) => sceneOf.get(w)).filter(Boolean))] as string[],
    targets: [{ label, box: { x: 0.06, y: 0.06, w: 0.88, h: 0.88 } }],
    source: {
      origin: 'Microsoft Fluent Emoji (flat), via @iconify-json/fluent-emoji-flat; word list: PictoConnect newcomer vocabulary',
      license: 'MIT (pictures) / CC0 (word list)',
      author: 'Microsoft Corporation',
    },
    styleVersion: 'dev-fluent-flat',
    review: 'pending',
    svg: svgFor(e.icon),
  } as Asset;
});

const pack: ContentPack = {
  id: 'newcomer-core',
  version: '1.0.0',
  name: 'Everyday newcomer vocabulary',
  note:
    `${assets.length} pictures for ${candidates.length - gaps.length} of the ${candidates.length} newcomer words that had none. ` +
    'Matched by the AI layer and allowed to use honest stand-ins (woman for "mother", pill for "pharmacy"), so it is ' +
    'review: "pending" and every one is worth a human look. Words still without a picture are listed in ' +
    'content/wordlists/newcomer-gaps.json.',
  assets,
} as ContentPack;

if (DRY) {
  console.log(`DRY: would write ${assets.length} assets, ${gaps.length} still uncovered`);
} else {
  mkdirSync('content/packs/newcomer-core', { recursive: true });
  writeFileSync('content/packs/newcomer-core/pack.json', JSON.stringify(pack));
  writeFileSync(
    join(ROOT, 'content', 'wordlists', 'newcomer-gaps.json'),
    JSON.stringify({ note: 'Newcomer words with no honest picture yet.', count: gaps.length, words: gaps }, null, 2),
  );
  const mb = (JSON.stringify(pack).length / 1024 / 1024).toFixed(2);
  console.log(`\nwrote content/packs/newcomer-core/pack.json — ${assets.length} assets, ${mb} MB`);
  console.log(`matched ${candidates.length - gaps.length}/${candidates.length}; ${gaps.length} still uncovered`);
  if (hallucinated) console.log(`rejected ${hallucinated} invented icon names`);
  if (dropped) console.log(`dropped ${dropped} pairings the verify pass judged misleading`);
  if (gaps.length) console.log(`uncovered: ${gaps.join(', ')}`);
}
