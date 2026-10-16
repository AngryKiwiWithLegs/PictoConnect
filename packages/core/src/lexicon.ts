// How mastery changes.
//   unseen  -> learning : a highlighted word got a real response in a session
//                         (tap to listen, ✓, ✗, drawing; silence and "Didn't get it" do not count),
//                         or one correct self-study answer.
//   learning -> mastered: only self-study questions with >= 3 options, answered correctly
//                         several times in a row, in different contexts, spread over time.
//   mastered -> learning: a wrong answer during review.
// Session signals never make a word mastered: guessing ✓/✗ is a coin flip.

import { scheduleReview } from './review';
import type { ItemState, Lexicon, MasteryState } from './types';

export interface MasteryRules {
  /** Consecutive correct answers needed (initially set to 3). */
  streak: number;
  /** Fewest answer options that count toward mastery. */
  minOptions: number;
  /** Distinct contexts (picture / question type) needed inside the streak. */
  minContexts: number;
  /** Minimum time between the first and last answer of the streak. */
  minSpanMs: number;
}

export const DEFAULT_MASTERY: MasteryRules = {
  streak: 3,
  minOptions: 3,
  minContexts: 2,
  minSpanMs: 20 * 60 * 60 * 1000,
};

export type Signal =
  | { kind: 'session'; lemma: string; response: 'tap' | 'yes' | 'no' | 'draw' | 'lost'; at: number }
  | { kind: 'ladder'; lemma: string; correct: boolean; options: number; context: string; at: number }
  /** "I don't know": never a loss for the learner, but it ends a streak. */
  | { kind: 'unknown'; lemma: string; at: number };

export function stateOf(lexicon: Lexicon, lemma: string): MasteryState {
  return lexicon[lemma]?.state ?? 'unseen';
}

function fresh(lemma: string, origin: ItemState['origin']): ItemState {
  return { lemma, state: 'unseen', seen: 0, correct: 0, streak: 0, streakContexts: [], origin };
}

/** Returns a new lexicon; the input is not modified. */
export function applySignal(lexicon: Lexicon, signal: Signal, rules: MasteryRules = DEFAULT_MASTERY): Lexicon {
  const prev = lexicon[signal.lemma] ?? fresh(signal.lemma, signal.kind === 'session' ? 'session' : 'ladder');
  const item: ItemState = { ...prev, streakContexts: [...prev.streakContexts], lastSeenAt: signal.at };

  switch (signal.kind) {
    case 'session': {
      if (signal.response === 'lost') return lexicon;
      item.seen += 1;
      if (item.state === 'unseen') item.state = 'learning';
      break;
    }
    case 'unknown': {
      item.seen += 1;
      resetStreak(item);
      break;
    }
    case 'ladder': {
      item.seen += 1;
      const wasMastered = prev.state === 'mastered';
      if (!signal.correct) {
        resetStreak(item);
        if (item.state === 'mastered') item.state = 'learning';
        // A missed review: FSRS "Again" pulls the next due date back in.
        if (wasMastered) {
          item.review = scheduleReview(prev.review, false, signal.at);
          item.nextReviewAt = item.review.due;
        }
        break;
      }
      item.correct += 1;
      if (item.state === 'unseen') item.state = 'learning';
      if (signal.options < rules.minOptions) break;
      if (item.streak === 0) item.streakStartedAt = signal.at;
      item.streak += 1;
      if (!item.streakContexts.includes(signal.context)) item.streakContexts.push(signal.context);
      const span = signal.at - (item.streakStartedAt ?? signal.at);
      if (
        item.state === 'learning' &&
        item.streak >= rules.streak &&
        item.streakContexts.length >= rules.minContexts &&
        span >= rules.minSpanMs
      ) {
        item.state = 'mastered';
      }
      // Starts the review clock the moment a word becomes mastered, and
      // pushes it further out each time a review answer is correct.
      if (wasMastered || item.state === 'mastered') {
        item.review = scheduleReview(prev.review, true, signal.at);
        item.nextReviewAt = item.review.due;
      }
      break;
    }
  }
  return { ...lexicon, [signal.lemma]: item };
}

function resetStreak(item: ItemState) {
  item.streak = 0;
  item.streakContexts = [];
  item.streakStartedAt = undefined;
}

/** What the tutor's phone may see during a session: states only, nothing else. */
export function lexiconSnapshot(lexicon: Lexicon): Record<string, MasteryState> {
  const out: Record<string, MasteryState> = {};
  for (const [lemma, item] of Object.entries(lexicon)) {
    if (item.state !== 'unseen') out[lemma] = item.state;
  }
  return out;
}

/** Rebuilds a minimal lexicon from a snapshot (tutor side, discarded after the session). */
export function lexiconFromSnapshot(snapshot: Record<string, MasteryState>): Lexicon {
  const out: Lexicon = {};
  for (const [lemma, state] of Object.entries(snapshot)) out[lemma] = { ...fresh(lemma, 'session'), state };
  return out;
}
