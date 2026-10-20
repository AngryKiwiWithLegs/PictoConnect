// Question words as symbols (the plan's "practice steps" #4): the 8 fixed question words (the same
// set as text.ts's QUESTION_WORDS, treated as fixed symbols and never pushed
// into the learner's lexicon by match.ts's rule 6) get their own small,
// self-contained icon set here — distinct from the open content pack,
// because they're a closed set taught as symbols, not vocabulary. Answers still
// rely on choosing: recognition is a plain multiple-choice pick with no FSRS/streak
// bookkeeping — there are only 8 of them, and the document never asks for
// spaced review on a fixed closed set the way it does for open vocabulary.

import type { Asset } from './types';

const ICON = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#F4EEFF"/>${body}</svg>`;

function questionAsset(word: string, svgBody: string): Asset {
  return {
    id: `qword-${word}`,
    kind: 'image',
    label: word,
    words: [word],
    concept: 'other',
    scenes: [],
    targets: [{ label: word, box: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 } }],
    source: { origin: 'PictoConnect (hand-drawn placeholder)', license: 'project-owned' },
    styleVersion: 'question-symbol-v1',
    review: 'approved',
    svg: ICON(svgBody),
  };
}

export const QUESTION_WORD_ASSETS: Asset[] = [
  questionAsset(
    'what',
    '<path d="M24 24a8 8 0 1 1 11 7.4c-2 .8-3 2.4-3 4.2v2" stroke="#1D2125" stroke-width="4" stroke-linecap="round" fill="none"/><circle cx="32" cy="46" r="2.6" fill="#1D2125"/>',
  ),
  questionAsset(
    'where',
    '<path d="M32 46c8-9 13-15.5 13-22a13 13 0 1 0-26 0c0 6.5 5 13 13 22z" fill="none" stroke="#1D2125" stroke-width="4"/><circle cx="32" cy="24" r="5" fill="#1D2125"/>',
  ),
  questionAsset(
    'who',
    '<circle cx="32" cy="24" r="9" fill="none" stroke="#1D2125" stroke-width="4"/><path d="M16 48c1.5-9 7-13.5 16-13.5S46.5 39 48 48" fill="none" stroke="#1D2125" stroke-width="4" stroke-linecap="round"/>',
  ),
  questionAsset(
    'when',
    '<circle cx="32" cy="32" r="18" fill="none" stroke="#1D2125" stroke-width="4"/><path d="M32 22v10l8 6" fill="none" stroke="#1D2125" stroke-width="4" stroke-linecap="round"/>',
  ),
  questionAsset(
    'why',
    '<path d="M32 14a13 13 0 0 0-7 24c1.5 1 2 2 2 3.5V44h10v-2.5c0-1.5.5-2.5 2-3.5a13 13 0 0 0-7-24z" fill="none" stroke="#1D2125" stroke-width="4"/><path d="M27 50h10M28.5 54h7" stroke="#1D2125" stroke-width="4" stroke-linecap="round"/>',
  ),
  questionAsset(
    'how',
    '<path d="M44 24a14 14 0 1 0 2 12" fill="none" stroke="#1D2125" stroke-width="4" stroke-linecap="round"/><path d="M46 16v10h-10" fill="none" stroke="#1D2125" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  questionAsset(
    'which',
    '<path d="M20 46V34c0-6 5-8 8-8M44 46V34c0-6-5-8-8-8M28 26l-3-5 6 1M36 26l3-5-6 1" fill="none" stroke="#1D2125" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  questionAsset(
    'whose',
    '<path d="M20 44V26a3 3 0 0 1 6 0v10M26 36V22a3 3 0 0 1 6 0v12M32 36V24a3 3 0 0 1 6 0v10M38 34v-6a3 3 0 0 1 6 0v8a10 10 0 0 1-10 10h-6a10 10 0 0 1-9-6l-4-8" fill="none" stroke="#1D2125" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
];

export interface QuestionWordRound {
  target: Asset;
  choices: Asset[];
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Picks one of the 8 as the target plus `count-1` others as distractors — a closed pool, so no scene/concept ranking is needed the way pickDistractors does for the open pack. */
export function nextQuestionWordRound(count = 3, rand: () => number = Math.random): QuestionWordRound {
  const shuffled = shuffle(QUESTION_WORD_ASSETS, rand);
  const target = shuffled[0]!;
  const choices = shuffle(shuffled.slice(0, Math.min(count, shuffled.length)), rand);
  return { target, choices };
}
