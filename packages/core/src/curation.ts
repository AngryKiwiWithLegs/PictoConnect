// What a person decided after looking at the picture library word by word.
//
// Two of the packs are built by scripts (one by matching icon names, one by an
// AI pass), and a script cannot see that "arm" was given a picture of a leg.
// Those decisions live here rather than inside the generated pack.json files,
// so rebuilding a pack never brings a rejected picture back.
//
// The rule throughout is the plan's rule 7: no picture is better than a wrong
// one. A word is dropped when its picture shows something else ("back" as a
// body part -> a "BACK" arrow), or when the word has several everyday senses
// and the picture only fits the rarer one ("cross the street" -> a red ✗).

import type { Asset, ContentPack } from './types';

export interface Curation {
  /** word or expression -> the one asset id that should answer for it. */
  use: Record<string, string>;
  /** Like `use`, for words that name an action rather than a thing. */
  useAction: Record<string, string>;
  /** Words that must not show any picture. */
  drop: readonly string[];
}

const words = (s: string) => s.trim().split(/\s+/);

export const CURATION: Curation = {
  use: {
    arm: 'ngsl-flexed-biceps',
    head: 'icons-speaking-head',
    orange: 'icons-tangerine',
    nut: 'icons-peanuts',
    glass: 'icons-tumbler-glass',
    farm: 'icons-tractor',
    animal: 'icons-paw-prints',
    disease: 'ngsl-microbe',
    germ: 'ngsl-microbe',
    kitchen: 'pot-of-food',
    pub: 'ngsl-beer-mug',
    sport: 'ngsl-soccer-ball',
    space: 'icons-milky-way',
    restroom: 'toilet',
    storm: 'icons-cloud-with-lightning-and-rain',
    lightning: 'icons-cloud-with-lightning',
    haircut: 'icons-person-getting-haircut',
    passport: 'icons-passport-control',
    left: 'icons-left-arrow',
    right: 'icons-right-arrow',
    morning: 'icons-sunrise',
    sunrise: 'icons-sunrise',
  },
  useAction: {
    sit: 'ngsl-seat',
    sign: 'writing-hand',
    sneeze: 'icons-sneezing-face',
    yawn: 'icons-yawning-face',
  },
  drop: [
    // Shows something else.
    ...words(`back roof financial invest grammar increase upper credit structure architecture reader
      teenager open close damage machine entry contact menu choice consultant technology core field
      current switch evidence reduce lie single universal leader error negative fairly equally
      stability ground effort source pretty lovely designer musician race club below indicate strike
      hair rank match oil transfer beat recovery copy none overseas vessel pop bottle cancer
      psychological hate tape lawyer proper combination guarantee biological metal fifteen soil gate
      historic album catalog mate cream sake continuous lonely shovel sugar financial warm heat
      society committee personnel century executive certainly complete mark permit definitely approval
      permission fulfill accomplish analysis researcher act show performance engage association unite
      level budget analyze statistic serve bar employment same`),
    // Several everyday senses; expressions.ts covers the ones worth a picture.
    ...words('give break pick save cross throw check watch game first'),
  ],
};

/**
 * Applies the decisions above. Assets are copied, never modified, and an asset
 * left with no words stays available by id (a saved card may still show it).
 */
export function curatePacks(packs: ContentPack[], curation: Curation): ContentPack[] {
  const present = new Set(packs.flatMap((p) => p.assets.map((a) => a.id)));
  const chosen = new Map<string, { id: string; action: boolean }>();
  for (const [word, id] of Object.entries(curation.use)) if (present.has(id)) chosen.set(word, { id, action: false });
  for (const [word, id] of Object.entries(curation.useAction)) if (present.has(id)) chosen.set(word, { id, action: true });
  const drop = new Set(curation.drop);

  const added = new Map<string, { words: string[]; actions: string[] }>();
  for (const [word, { id, action }] of chosen) {
    const entry = added.get(id) ?? { words: [], actions: [] };
    entry.words.push(word);
    if (action) entry.actions.push(word);
    added.set(id, entry);
  }

  const edit = (asset: Asset): Asset => {
    const extra = added.get(asset.id);
    const kept = asset.words.filter((w) => !drop.has(w.toLowerCase()) && !chosen.has(w.toLowerCase()));
    if (!extra && kept.length === asset.words.length) return asset;
    return {
      ...asset,
      words: [...kept, ...(extra?.words ?? [])],
      actions: [...(asset.actions ?? []).filter((w) => kept.includes(w)), ...(extra?.actions ?? [])],
    };
  };
  return packs.map((pack) => ({ ...pack, assets: pack.assets.map(edit) }));
}
