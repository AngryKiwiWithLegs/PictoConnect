import { describe, expect, it } from 'vitest';
import { applySignal, type Signal } from '../src/lexicon';
import { dueForReview, scheduleReview } from '../src/review';
import type { Lexicon } from '../src/types';

const H = 60 * 60 * 1000;
const run = (signals: Signal[], start: Lexicon = {}) => signals.reduce((lex, s) => applySignal(lex, s), start);

describe('scheduleReview', () => {
  it('a first correct review pushes the due date into the future', () => {
    const now = 0;
    const card = scheduleReview(undefined, true, now);
    expect(card.due).toBeGreaterThan(now);
    expect(card.reps).toBe(1);
    expect(card.lapses).toBe(0);
  });

  it('a wrong review schedules a sooner recheck than a correct one would, from the same prior state', () => {
    const now = 0;
    const seed = scheduleReview(undefined, true, now - 30 * 24 * H);
    const wrong = scheduleReview(seed, false, now);
    const right = scheduleReview(seed, true, now);
    expect(wrong.due).toBeLessThan(right.due);
  });
});

describe('mastery feeds the review schedule', () => {
  it('becoming mastered starts a review schedule in the future', () => {
    const lex = run([
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'pic1', at: 0 },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 4, context: 'pic2', at: 10 * H },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'pic1', at: 26 * H },
    ]);
    expect(lex.cup!.state).toBe('mastered');
    expect(lex.cup!.nextReviewAt).toBeGreaterThan(26 * H);
    expect(dueForReview(lex, 26 * H)).toEqual([]);
    expect(dueForReview(lex, lex.cup!.nextReviewAt!)).toEqual(['cup']);
  });

  it('a missed review pulls the next due date in rather than leaving it far out', () => {
    const mastered = run([
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'pic1', at: 0 },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 4, context: 'pic2', at: 10 * H },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'pic1', at: 26 * H },
    ]);
    const dueAt = mastered.cup!.nextReviewAt!;
    const afterMiss = applySignal(mastered, { kind: 'ladder', lemma: 'cup', correct: false, options: 3, context: 'pic1', at: dueAt });
    expect(afterMiss.cup!.state).toBe('learning');
    expect(afterMiss.cup!.nextReviewAt).toBeLessThan(dueAt + 30 * 24 * H);
  });
});
