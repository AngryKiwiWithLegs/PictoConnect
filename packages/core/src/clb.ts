// Back-end CLB levels 1-3 reference (the plan: "Difficulty: how common the word is, sentence length, whether it can be drawn; aligned with
// the Canadian Language Benchmarks (CLB)... covering the lowest levels 1 to 3 first, as a back-end reference only, never shown in the interface"):
// there is no free, authoritative CLB-tagged wordlist to import, so this is a
// deliberately simple, documented heuristic — never shown to a learner or
// tutor, never used to gate anything. It exists so content can eventually be
// sequenced by real-world survival-literacy level instead of import order.

import type { Asset, Concept } from './types';

/** Scenes core to CLB 1 (first-contact survival vocabulary). */
const CLB1_SCENES = new Set(['home', 'food', 'body', 'family', 'clothes', 'feelings' /* basic face words, not abstract feelings */]);
/** Scenes that need a bit more context to use (CLB 2). */
const CLB2_SCENES = new Set(['school', 'shopping', 'work', 'transit', 'weather', 'animals', 'clinic']);

const ABSTRACT_CONCEPTS: Concept[] = ['feeling', 'other'];

/**
 * A rough 1-3 estimate: concrete, single-word, core-survival-scene nouns
 * sort to 1; actions and secondary scenes sort to 2; abstract concepts,
 * phrases, or anything with no recognized scene sort to 3. Clamped to 1-3.
 */
export function estimateClb(asset: Pick<Asset, 'label' | 'concept' | 'scenes'>): 1 | 2 | 3 {
  let level: number;
  if (ABSTRACT_CONCEPTS.includes(asset.concept)) {
    level = 3;
  } else if (asset.concept === 'action') {
    level = asset.scenes.some((s) => CLB1_SCENES.has(s)) ? 2 : 3;
  } else if (asset.scenes.some((s) => CLB1_SCENES.has(s))) {
    level = 1;
  } else if (asset.scenes.some((s) => CLB2_SCENES.has(s))) {
    level = 2;
  } else {
    level = 3;
  }
  // A multi-word label ("takes the bus") needs more sentence-building than a
  // single word, so it never counts as the most basic level.
  if (asset.label.trim().includes(' ') && level < 2) level = 2;
  return Math.min(3, Math.max(1, level)) as 1 | 2 | 3;
}

export function tagClb<T extends Pick<Asset, 'label' | 'concept' | 'scenes'>>(asset: T): T & { clb: 1 | 2 | 3 } {
  return { ...asset, clb: estimateClb(asset) };
}
