// Review and pacing (spaced repetition): schedules *when* a mastered word comes back
// for review. Deliberately not invented in-house — this wraps the open-source
// FSRS algorithm (ts-fsrs) per the roadmap's "instead of inventing one". Promotion between
// unseen/learning/mastered stays lexicon.ts's own streak rule; this file only
// decides timing, for review sessions that just ask "do you still know this?".

import { createEmptyCard, fsrs, Rating, type Card as FsrsCard } from 'ts-fsrs';
import type { ItemState } from './types';

/** Plain-number mirror of ts-fsrs's Card, so ItemState stays JSON-serializable. */
export interface ReviewCard {
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: number;
}

const scheduler = fsrs();

function toPlain(card: FsrsCard): ReviewCard {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review?.getTime(),
  };
}

function toFsrs(card: ReviewCard): FsrsCard {
  return {
    ...card,
    due: new Date(card.due),
    last_review: card.last_review !== undefined ? new Date(card.last_review) : undefined,
  } as FsrsCard;
}

/**
 * Advances (or starts) a word's review schedule. `correct` false = FSRS
 * "Again" (forgotten); true = "Good". There is no "Hard"/"Easy" distinction
 * here — a review is a simple recall check, not a graded quiz.
 */
export function scheduleReview(prev: ReviewCard | undefined, correct: boolean, now: number): ReviewCard {
  const card = prev ? toFsrs(prev) : createEmptyCard(now);
  const grade = correct ? Rating.Good : Rating.Again;
  const { card: next } = scheduler.next(card, now, grade);
  return toPlain(next);
}

/** Mastered words whose review is due now (or were never scheduled yet). */
export function dueForReview(lexicon: Record<string, ItemState>, now: number): string[] {
  return Object.entries(lexicon)
    .filter(([, item]) => item.state === 'mastered' && (!item.nextReviewAt || item.nextReviewAt <= now))
    .map(([lemma]) => lemma);
}
