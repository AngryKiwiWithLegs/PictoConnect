// Ladder: word-picture matching, the simplest self-study exercise.
// Picks what to practice next, how many choices to show, and which pictures
// to use as distractors — kept here (not in the UI) so it's covered by
// plain unit tests, same spirit as match.ts.

import type { PackIndex } from './match';
import { bestAsset } from './match';
import { dueForReview } from './review';
import type { Asset, Lexicon } from './types';

export interface PracticeItem {
  lemma: string;
  asset: Asset;
  /** 'learn' = still in the learning state; 'review' = mastered, due for a recall check. */
  mode: 'learn' | 'review';
}

/**
 * What to practice next: words still being learned come first (least
 * recently seen first, so nothing is neglected), then mastered words whose
 * review is due. Null when there is nothing to practice yet — a fresh
 * learner with no classroom history, or everything is caught up.
 */
export function nextPracticeItem(lexicon: Lexicon, index: PackIndex, now: number): PracticeItem | null {
  const learning = Object.entries(lexicon)
    .filter(([, item]) => item.state === 'learning')
    .sort((a, b) => (a[1].lastSeenAt ?? 0) - (b[1].lastSeenAt ?? 0));
  for (const [lemma] of learning) {
    const asset = bestAsset(lemma, index);
    if (asset) return { lemma, asset, mode: 'learn' };
  }
  for (const lemma of dueForReview(lexicon, now)) {
    const asset = bestAsset(lemma, index);
    if (asset) return { lemma, asset, mode: 'review' };
  }
  return null;
}

/** Choices grow with how many times this word has already been answered correctly (2 -> 3 -> 4). */
export function optionsFor(correctSoFar: number): 2 | 3 | 4 {
  if (correctSoFar >= 2) return 4;
  if (correctSoFar >= 1) return 3;
  return 2;
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Distractor pictures for a word-picture match, preferring assets that share
 * the target's concept or a scene over unrelated ones — "put cat as the distractor for dog,
 * not car, so a correct answer means something". Falls back to whatever's left if the pack is too
 * small to find enough close distractors.
 *
 * The packs overlap, so the same drawing exists under several ids. A distractor
 * never looks like the target or another choice, and never stands for a word
 * the target also stands for: both would mark a right answer as wrong.
 */
export function pickDistractors(target: Asset, count: number, allAssets: Asset[], rand: () => number = Math.random): Asset[] {
  const looks = (a: Asset) => a.svg ?? a.uri ?? a.id;
  const pool = allAssets.filter(
    (a) => a.id !== target.id && a.review !== 'rejected' && looks(a) !== looks(target) && !a.words.some((w) => target.words.includes(w)),
  );
  const sharesScene = (a: Asset) => a.scenes.some((s) => target.scenes.includes(s));
  // "object" alone doesn't tell a cup from a car — concept is too broad to
  // rank on its own, so the scene (the actual "category" a tutor would mean,
  // e.g. "animals") decides first; concept only breaks ties within that.
  const tightest = pool.filter((a) => sharesScene(a) && a.concept === target.concept);
  const sameScene = pool.filter((a) => sharesScene(a) && a.concept !== target.concept);
  const sameConcept = pool.filter((a) => !sharesScene(a) && a.concept === target.concept);
  const rest = pool.filter((a) => !sharesScene(a) && a.concept !== target.concept);
  const ranked = [...shuffle(tightest, rand), ...shuffle(sameScene, rand), ...shuffle(sameConcept, rand), ...shuffle(rest, rand)];
  const out: Asset[] = [];
  for (const a of ranked) {
    if (out.length >= count) break;
    if (out.some((o) => looks(o) === looks(a))) continue;
    out.push(a);
  }
  return out;
}

/** Builds the full set of choices for one question: the target plus its distractors, shuffled. */
export function buildChoices(target: Asset, optionCount: number, allAssets: Asset[], rand: () => number = Math.random): Asset[] {
  const distractors = pickDistractors(target, Math.max(0, optionCount - 1), allAssets, rand);
  return shuffle([target, ...distractors], rand);
}
