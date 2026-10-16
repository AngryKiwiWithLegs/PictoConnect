// Import the tutor's own picture library (M1 roadmap): reads a folder of the tutor's own photos
// plus one label spreadsheet, and writes a content pack — the same format
// build-dev-pack.ts produces, so nothing downstream has to know the
// pictures didn't come from Fluent Emoji.
//
// Usage:
//   npm run pack:import -- --dir ./my-photos --labels ./my-photos/labels.csv --id my-school --name "My School's Pictures"
//
// labels.csv columns (header row required), ";"-separated lists within a cell:
//   file,label,words,concept,scenes,actions,circle,origin,license,author,review
//
//   file     the image filename inside --dir (jpg/png/webp/svg)
//   label    canonical English label, e.g. "cup"
//   words    lemmas this picture can stand for, e.g. "cup;drink;juice"
//   concept  object|place|person|body|action|feeling|other
//   scenes   e.g. "food;home"
//   actions  optional: which of words are actions, e.g. "drink"
//   circle   optional: what the one circle target is named; defaults to label
//   origin   where this photo came from (a person's name, "tutor's own photo", ...)
//   license  the real license/permission status — do not guess
//   author   optional
//   review   optional: "approved" to skip manual review; anything else (or
//            blank) becomes "pending" — verifying each picture's license is a human's job, this
//            script will not approve a picture on its own.
//
// Unlisted fields (circle box) default to the whole picture; adjust pack.json
// by hand afterwards for anything that needs a tighter circle.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { estimateClb } from '../packages/core/src/clb';
import { estimateTasks } from '../packages/core/src/taskTags';
import type { Asset, Concept, ContentPack } from '../packages/core/src/types';

const CONCEPTS: Concept[] = ['object', 'place', 'person', 'body', 'action', 'feeling', 'other'];
const FULL = { x: 0.06, y: 0.06, w: 0.88, h: 0.88 } as const;

// Copyright and content safety (the plan: "intake filters out images that might trigger trauma, such as war and violence"): a
// deliberately narrow, specific blocklist — common safety/emergency
// vocabulary ("fire", "knife", "ambulance"...) stays allowed, since those are
// legitimate CLB 1-3 survival words, not trauma content. A match here is a
// hard stop: the importer edits the row or the resulting pack.json by hand,
// the script never guesses its way past this.
const CONTENT_SAFETY_BLOCKLIST = [
  'war', 'warzone', 'battlefield', 'gun', 'firearm', 'weapon', 'bomb', 'explosive', 'grenade',
  'corpse', 'dead body', 'gore', 'massacre', 'genocide', 'torture', 'execution',
  'suicide', 'self-harm', 'self harm', 'rape', 'sexual assault', 'molest',
];

function checkContentSafety(i: number, label: string, words: string[], scenes: string[]) {
  const haystack = [label, ...words, ...scenes].join(' ').toLowerCase();
  const hit = CONTENT_SAFETY_BLOCKLIST.find((term) => haystack.includes(term));
  if (hit) {
    throw new Error(
      `labels row ${i + 2}: "${hit}" matched the content-safety blocklist (the plan: "filter out images that might trigger trauma, such as war and violence") — ` +
        `a human needs to confirm this is actually appropriate for a learner before it goes in; remove the row or edit pack.json by hand once reviewed.`,
    );
  }
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const dir = arg('dir');
const labelsPath = arg('labels');
const id = arg('id');
const name = arg('name') ?? id;
if (!dir || !labelsPath || !id) {
  console.error('usage: npm run pack:import -- --dir <photos folder> --labels <labels.csv> --id <pack-id> [--name "Display name"]');
  process.exit(1);
}

/** Minimal CSV: no quoted commas. A labels sheet is small and hand-made; keep this dependency-free. */
function parseCsv(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) return [];
  const header = lines[0]!.split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(',');
    const row: Record<string, string> = {};
    header.forEach((h, i) => (row[h] = (cells[i] ?? '').trim()));
    return row;
  });
}

const list = (cell: string | undefined) =>
  (cell ?? '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

const rows = parseCsv(readFileSync(labelsPath, 'utf8'));
if (!rows.length) {
  console.error(`${labelsPath}: no rows found`);
  process.exit(1);
}

const outDir = join(import.meta.dirname, '..', 'content', 'packs', id);
mkdirSync(outDir, { recursive: true });

let pending = 0;
const seen = new Set<string>();
const assets: Asset[] = rows.map((row, i) => {
  const file = row.file;
  if (!file) throw new Error(`labels row ${i + 2}: missing "file"`);
  const srcPath = join(dir, file);
  if (!existsSync(srcPath)) throw new Error(`labels row ${i + 2}: ${srcPath} does not exist`);
  const label = row.label || basename(file, extname(file));
  const assetId = `${id}-${label.replace(/\s+/g, '-').toLowerCase()}`;
  if (seen.has(assetId)) throw new Error(`duplicate asset id "${assetId}" (two rows resolve to the same label?)`);
  seen.add(assetId);

  const concept = row.concept as Concept;
  if (!CONCEPTS.includes(concept)) throw new Error(`labels row ${i + 2}: "${row.concept}" is not a valid concept (${CONCEPTS.join('|')})`);
  if (!row.license) throw new Error(`labels row ${i + 2}: "license" is required — verify the license status, don't leave it blank`);

  // Inlined as a data: URI (same spirit as the dev pack inlining SVG text) —
  // Metro can only bundle images it sees via a static require() at build
  // time, which a pack generated from an arbitrary folder can't produce, so
  // this is the one encoding that just works without touching the app build.
  const ext = extname(file).slice(1).toLowerCase();
  const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml' }[ext];
  if (!mime) throw new Error(`labels row ${i + 2}: unsupported image type "${ext}" (use jpg, png, webp or svg)`);
  const dataUri = `data:${mime};base64,${readFileSync(srcPath).toString('base64')}`;

  const review = row.review?.trim().toLowerCase() === 'approved' ? 'approved' : 'pending';
  if (review === 'pending') pending++;

  const circleLabel = row.circle || label;
  const words = list(row.words);
  if (!words.includes(label)) words.unshift(label);
  const scenes = list(row.scenes);
  checkContentSafety(i, label, words, scenes);

  return {
    id: assetId,
    kind: 'image',
    label,
    words,
    concept,
    ...(row.actions ? { actions: list(row.actions) } : {}),
    scenes,
    targets: [{ label: circleLabel, box: FULL }],
    source: { origin: row.origin || 'tutor-supplied', license: row.license, ...(row.author ? { author: row.author } : {}) },
    styleVersion: 'tutor-import-v1',
    review,
    uri: dataUri,
    clb: estimateClb({ label, concept, scenes }),
    tasks: estimateTasks(scenes),
  };
});

const pack: ContentPack = {
  id,
  version: '0.1.0',
  name: name!,
  note: pending ? `${pending} of ${assets.length} pictures are still pending review — see the intake pipeline in docs/product-plan.md.` : undefined,
  assets,
};

writeFileSync(join(outDir, 'pack.json'), JSON.stringify(pack, null, 2) + '\n');
console.log(`${id}: ${assets.length} assets (${pending} pending review) -> ${join(outDir, 'pack.json')}`);
if (pending) console.log(`Add this pack to apps/mobile/src/content.ts, and review each "pending" asset before using it in a real class.`);
