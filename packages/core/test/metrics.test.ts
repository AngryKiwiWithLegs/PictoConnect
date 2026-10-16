import { describe, expect, it } from 'vitest';
import { latencyPercentile, lostPerSession, lostTrendIsImproving, practiceDaysThisWeek, swapRate, weekRetentionRate, type SessionSummary } from '../src/metrics';
import type { ItemState } from '../src/types';

const DAY = 24 * 60 * 60 * 1000;
const session = (at: number, lostCount: number, utterances = 10, swaps = 0): SessionSummary => ({ at, utterances, lostCount, swaps });

describe('lostPerSession / lostTrendIsImproving', () => {
  it('orders sessions by time, not insertion order', () => {
    expect(lostPerSession([session(2 * DAY, 1), session(DAY, 5)])).toEqual([5, 1]);
  });

  it('is null (not a verdict) with fewer than 3 sessions', () => {
    expect(lostTrendIsImproving([session(DAY, 5), session(2 * DAY, 1)])).toBeNull();
  });

  it('true when the later sessions average fewer "Didn\'t get it" than the earlier ones', () => {
    const history = [session(DAY, 8), session(2 * DAY, 7), session(3 * DAY, 2), session(4 * DAY, 1)];
    expect(lostTrendIsImproving(history)).toBe(true);
  });

  it('false when it is getting worse, not better', () => {
    const history = [session(DAY, 1), session(2 * DAY, 2), session(3 * DAY, 7), session(4 * DAY, 8)];
    expect(lostTrendIsImproving(history)).toBe(false);
  });
});

describe('swapRate', () => {
  it('is the fraction of sentences that needed a "Swap picture"', () => {
    expect(swapRate(session(0, 0, 10, 3))).toBe(0.3);
  });

  it('is 0, not NaN, for a session with no utterances', () => {
    expect(swapRate(session(0, 0, 0, 0))).toBe(0);
  });
});

const item = (state: ItemState['state'], lastSeenAt: number): ItemState => ({
  lemma: 'cup',
  state,
  seen: 5,
  correct: 5,
  streak: 3,
  streakContexts: ['a', 'b'],
  origin: 'ladder',
  lastSeenAt,
});

describe('weekRetentionRate', () => {
  it('null when nothing has a week of history yet — not a false 0%', () => {
    expect(weekRetentionRate({ cup: item('mastered', Date.now()) }, Date.now())).toBeNull();
  });

  it('counts only words still mastered a week later, not ones knocked back to learning', () => {
    const now = Date.now();
    const lexicon = {
      cup: item('mastered', now - 8 * DAY),
      dog: item('learning', now - 8 * DAY), // was knocked back by a missed review
      cat: item('mastered', now - 8 * DAY),
    };
    expect(weekRetentionRate(lexicon, now)).toBeCloseTo(2 / 3);
  });
});

describe('practiceDaysThisWeek', () => {
  it('counts distinct days, not opens', () => {
    const now = Date.now();
    const today = Math.floor(now / DAY) * DAY + 1000;
    expect(practiceDaysThisWeek([today, today + 1000, today + 2000], now)).toBe(1);
  });

  it('ignores opens from more than a week ago', () => {
    expect(practiceDaysThisWeek([Date.now() - 10 * DAY], Date.now())).toBe(0);
  });
});

describe('latencyPercentile', () => {
  it('returns null with no samples instead of a misleadingly instant 0', () => {
    expect(latencyPercentile([], 0.5)).toBeNull();
  });

  it('computes the p50 and p90 of real samples', () => {
    const samples = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
    expect(latencyPercentile(samples, 0.5)).toBe(600);
    expect(latencyPercentile(samples, 0.9)).toBe(1000);
  });

  it('is not thrown off by insertion order', () => {
    expect(latencyPercentile([500, 100, 300], 0.5)).toBe(300);
  });
});
