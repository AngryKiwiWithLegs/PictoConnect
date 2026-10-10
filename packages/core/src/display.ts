// How much English is on screen (屏幕上英文的多少). English is always shown;
// the amount grows with the learner's progress, with no setting for the tutor:
//   level 1: picture + one word         cup
//   level 2: picture + short phrase     a cup
//   level 3: picture + whole sentence   This is my cup.

import type { Frame } from './match';
import type { Lexicon } from './types';

export type EnglishLevel = 1 | 2 | 3;

export const LEVEL_THRESHOLDS = { phrase: 10, sentence: 40 } as const;

export function englishLevel(lexicon: Lexicon | Record<string, string>): EnglishLevel {
  const known = Object.values(lexicon).filter((v) => (typeof v === 'string' ? v : v.state) !== 'unseen').length;
  if (known >= LEVEL_THRESHOLDS.sentence) return 3;
  if (known >= LEVEL_THRESHOLDS.phrase) return 2;
  return 1;
}

/** Indexes of the tokens to show at a level. Falls back to the whole sentence when nothing stands out. */
export function visibleTokens(frame: Frame, level: EnglishLevel): Set<number> {
  const all = new Set(frame.tokens.map((_, i) => i));
  if (level === 3) return all;
  const key = (role: string) => role === 'highlight' || role === 'hint' || role === 'question';
  let anchors = frame.tokens.flatMap((t, i) => (key(t.role) ? [i] : []));
  if (!anchors.length && frame.circle) {
    anchors = frame.tokens.flatMap((t, i) => (t.lemma && t.lemma === frame.circle!.label ? [i] : []));
  }
  if (!anchors.length) return all;
  const shown = new Set<number>();
  const reach = level === 2 ? 2 : 0;
  for (const a of anchors) {
    for (let i = Math.max(0, a - reach); i <= Math.min(frame.tokens.length - 1, a + reach); i++) {
      if (frame.tokens[i]!.role !== 'punct') shown.add(i);
    }
  }
  return shown;
}
