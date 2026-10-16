// 带问号的名词 (方案 "练习的台阶" #3): a picture shown with a word asked in a
// questioning tone — "a dog?" — that may or may not actually match the
// picture; the learner answers yes or no, the same two-button shape as the
// classroom's ✓ ✗ (方案 "学会玩" teaches that shape first, in the classroom).
// A 2-option question never counts toward mastery on its own — lexicon.ts's
// minOptions guard already keeps it from advancing a streak — but it IS a
// genuinely different question TYPE from plain word-picture matching, which
// is exactly what "同一个词要在不同的图、不同的题型...反复出现" asks for.

import { pickDistractors } from './practice';
import type { Asset } from './types';

export interface QuestionedCard {
  lemma: string;
  /** The picture actually shown — may or may not be the word's own. */
  shown: Asset;
  /** The right answer: does `shown` really depict `lemma`? */
  isMatch: boolean;
}

export function buildQuestioned(lemma: string, target: Asset, allAssets: Asset[], rand: () => number = Math.random): QuestionedCard {
  if (rand() < 0.5) return { lemma, shown: target, isMatch: true };
  const [wrong] = pickDistractors(target, 1, allAssets, rand);
  return wrong ? { lemma, shown: wrong, isMatch: false } : { lemma, shown: target, isMatch: true };
}
