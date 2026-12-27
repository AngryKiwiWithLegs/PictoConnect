/**
 * Index every picture the app already ships.
 *
 * The NGSL import (scripts/import-ngsl.ts) worked the wrong way round: it
 * started from a list of *frequent* words and went looking for a picture for
 * each. But frequency is not picturability. "Basketball" is trivial to draw
 * and exactly the kind of thing someone points at, yet it is nowhere near the
 * 2,818 most frequent words in general English — so the icon sat in the set,
 * downloaded and unreachable, along with ~2,700 others.
 *
 * This script goes the other way: for every icon in the set, make sure the
 * word that names it finds it. No AI and no guessing — the only claim being
 * made is "the picture called `basketball` is a picture of a basketball",
 * which is true by construction.
 *
 * What it deliberately does NOT do: invent synonyms, judge a word's concept,
 * or decide that `woman` should answer to "mother". Those need judgement and
 * are the AI pass's job. Everything here is review: 'pending', so any curated
 * asset still beats it (see bestAsset's approved-beats-pending rule).
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import type { Asset, ContentPack } from '../packages/core/src/types';
import { lemmaCandidates } from '../packages/core/src/text';

const require_ = createRequire(import.meta.url);
const emoji = require_('@iconify-json/fluent-emoji-flat/icons.json') as {
  width?: number;
  height?: number;
  icons: Record<string, { body: string; width?: number; height?: number }>;
};

// Same exclusions the NGSL import uses: skin-tone and direction variants are
// duplicates of one picture, and flags, keycaps and UI buttons are not things
// anyone needs to point at in a lesson.
const VARIANT = /-(light|medium|medium-light|medium-dark|dark)$|facing-right/;
const NOT_VOCAB =
  /^(flag-|regional-indicator|keycap|letter-|digit-|input-|japanese-|chart-|clock-|squared|button|arrow)|button$|-selector$/;

function svgFor(name: string): string {
  const icon = emoji.icons[name]!;
  const w = icon.width ?? emoji.width ?? 32;
  const h = icon.height ?? emoji.height ?? 32;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${icon.body}</svg>`;
}

/**
 * Which *words* are already reachable — not which icons.
 *
 * The distinction is the whole point. The soccer ball picture was already in
 * the NGSL pack, but indexed under the single word "ball", so "I like soccer"
 * found nothing and fell back to drawing a heart for "like". Excluding an icon
 * because it exists somewhere would leave that hole open forever; excluding a
 * *word* because it already resolves is what actually avoids duplicates.
 *
 * Skipping this pack's own previous output matters too: read it back and every
 * word looks covered, so the rebuild silently produces nothing.
 */
const covered = new Set<string>();
for (const dir of readdirSync('content/packs')) {
  if (dir === 'icons-all') continue;
  let pack: ContentPack;
  try {
    pack = JSON.parse(readFileSync(`content/packs/${dir}/pack.json`, 'utf8')) as ContentPack;
  } catch {
    continue;
  }
  for (const a of pack.assets) {
    // Record every form the matcher could reduce the word to. Without this,
    // a curated picture indexed as "shoe" leaves "shoes" looking uncovered,
    // and this pack adds a ballet shoe that then beats it.
    for (const w of [a.label, ...a.words]) {
      for (const form of lemmaCandidates(w.toLowerCase())) covered.add(form);
      covered.add(w.toLowerCase());
    }
  }
}

const catalogue = Object.keys(emoji.icons).filter((n) => !VARIANT.test(n) && !NOT_VOCAB.test(n));

/**
 * Single words that may stand for a picture with a longer name.
 *
 * This used to be automatic (any word that appears in only one icon's name),
 * and it taught nonsense: "floor" drew rolling-on-the-floor-laughing, "speak"
 * drew speak-no-evil-monkey, "name" drew a name badge, "die" drew a game die.
 * Whether a part of a name means the thing in the picture takes a person to
 * decide, so the list is written by hand: word -> icon.
 */
const PART_NAMES: Record<string, string> = {
  atm: 'atm-sign', baggage: 'baggage-claim', baguette: 'baguette-bread', ballet: 'ballet-shoes',
  barber: 'barber-pole', birthday: 'birthday-cake', boxing: 'boxing-glove', carousel: 'carousel-horse',
  chess: 'chess-pawn', christmas: 'christmas-tree', circus: 'circus-tent', clown: 'clown-face',
  confused: 'confused-face', confetti: 'confetti-ball', couch: 'couch-and-lamp', curry: 'curry-rice',
  euro: 'euro-banknote', fax: 'fax-machine', honey: 'honey-pot', kiwi: 'kiwi-fruit', lotion: 'lotion-bottle',
  maple: 'maple-leaf', passport: 'passport-control', pea: 'pea-pod', pickup: 'pickup-truck',
  playground: 'playground-slide', pan: 'shallow-pan-of-food', poultry: 'poultry-leg', puzzle: 'puzzle-piece',
  recycling: 'recycling-symbol', santa: 'santa-claus', sewing: 'sewing-needle', sleepy: 'sleepy-face',
  sneezing: 'sneezing-face', soccer: 'soccer-ball', takeout: 'takeout-box', teddy: 'teddy-bear',
  yawning: 'yawning-face', yen: 'yen-banknote', hockey: 'ice-hockey', skate: 'ice-skate', corn: 'ear-of-corn',
  lightning: 'cloud-with-lightning', palette: 'artist-palette', chick: 'baby-chick', mug: 'beer-mug',
  pepper: 'bell-pepper', mushroom: 'brown-mushroom', blossom: 'cherry-blossom', lamp: 'couch-and-lamp',
  mask: 'face-with-medical-mask', nest: 'empty-nest', folder: 'file-folder', projector: 'film-projector',
  extinguisher: 'fire-extinguisher', fan: 'folding-hand-fan', clover: 'four-leaf-clover', fries: 'french-fries',
  wheelchair: 'manual-wheelchair', haircut: 'person-getting-haircut', massage: 'person-getting-massage',
  juggling: 'person-juggling', kneeling: 'person-kneeling', surfing: 'person-surfing', wrestling: 'person-wrestling',
  bowing: 'person-bowing', beard: 'man-beard', bald: 'man-bald', vampire: 'man-vampire', zombie: 'man-zombie',
  headscarf: 'woman-with-headscarf', turban: 'man-wearing-turban', helmet: 'rescue-workers-helmet',
  medal: 'sports-medal', lantern: 'red-paper-lantern', triangle: 'red-triangle', coaster: 'roller-coaster',
  vest: 'safety-vest', ruler: 'straight-ruler', microphone: 'studio-microphone', sandal: 'thong-sandal',
  scooter: 'kick-scooter', swimsuit: 'one-piece-swimsuit', monocle: 'face-with-monocle', temple: 'hindu-temple',
  battery: 'low-battery', wand: 'magic-wand', mechanic: 'mechanic', firefighter: 'firefighter',
};
const partOf = new Map<string, string[]>();
for (const [word, icon] of Object.entries(PART_NAMES)) {
  if (!emoji.icons[icon]) throw new Error(`PART_NAMES: no icon called ${icon}`);
  partOf.set(icon, [...(partOf.get(icon) ?? []), word]);
}

const assets: Asset[] = [];
for (const name of catalogue) {
  const tokens = name.split('-').filter(Boolean);
  const phrase = tokens.join(' ');
  // The full name always, plus the shorter names a person has approved.
  const candidateWords = [...new Set([phrase, ...(partOf.get(name) ?? [])])];
  // Claim only the words nothing else answers yet. Claiming a covered word
  // too is how this pack quietly displaced better pictures: the curated
  // `person-swimming` is indexed as "swim", so an `icons-man-swimming` that
  // also claimed "swimming" won the sentence on the more literal match. Drop
  // the covered forms and it can only ever fill a hole, never take a place.
  const words = candidateWords.filter(
    (w) => !covered.has(w) && !lemmaCandidates(w).some((f) => covered.has(f)),
  );
  if (!words.length) continue;
  assets.push({
    id: `icons-${name}`,
    kind: 'image',
    label: phrase,
    words,
    concept: 'object',
    actions: [],
    scenes: [],
    targets: [{ label: phrase, box: { x: 0.06, y: 0.06, w: 0.88, h: 0.88 } }],
    source: {
      origin: 'Microsoft Fluent Emoji (flat), via @iconify-json/fluent-emoji-flat',
      license: 'MIT',
      author: 'Microsoft Corporation',
    },
    styleVersion: 'dev-fluent-flat',
    review: 'pending',
    svg: svgFor(name),
  } as Asset);
}

const pack: ContentPack = {
  id: 'icons-all',
  version: '1.0.0',
  name: 'Every shipped picture, by its own name',
  note:
    `${assets.length} pictures that the app already carried but could not reach, each indexed under the ` +
    'word that names it. Machine-generated and unreviewed (review: "pending"), so any curated or ' +
    'AI-matched asset takes precedence. Synonyms and concepts are deliberately absent — see ' +
    'scripts/import-icons.ts.',
  assets,
} as ContentPack;

writeFileSync('content/packs/icons-all/pack.json', JSON.stringify(pack));
const mb = (JSON.stringify(pack).length / 1024 / 1024).toFixed(2);
console.log(`wrote content/packs/icons-all/pack.json — ${assets.length} assets, ${mb} MB`);
