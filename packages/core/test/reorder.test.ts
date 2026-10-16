import { describe, expect, it } from 'vitest';
import { nextReorderCard, scrambleWords } from '../src/reorder';
import type { Card, Lexicon } from '../src/types';
import { index } from './fixtures';

const card = (sentence: string, createdAt = 0): Card => ({
  id: `c-${createdAt}`,
  sessionId: 's1',
  assetId: 'cup-with-straw',
  sentence,
  highlight: [],
  circle: null,
  createdAt,
});

const learning = (...lemmas: string[]): Lexicon =>
  Object.fromEntries(lemmas.map((l) => [l, { lemma: l, state: 'learning' as const, seen: 1, correct: 0, streak: 0, streakContexts: [], origin: 'session' as const }]));

describe('nextReorderCard', () => {
  it('picks a short card whose words are all already known', () => {
    const item = nextReorderCard([card('This is my cup.')], learning('this', 'be', 'my', 'cup'), index);
    expect(item?.words).toEqual(['This', 'is', 'my', 'cup']);
  });

  it('skips a card with an unseen word (bridging: one new thing at a time)', () => {
    expect(nextReorderCard([card('This is my cup.')], learning('this', 'be', 'my'), index)).toBeNull();
  });

  it('skips sentences that are too short or too long for a reordering puzzle', () => {
    expect(nextReorderCard([card('Stop.')], learning('stop'), index)).toBeNull();
    expect(
      nextReorderCard([card('This is my very very very long cup today.')], learning('this', 'be', 'my', 'very', 'long', 'cup', 'today'), index),
    ).toBeNull();
  });

  it('prefers the most recent eligible card', () => {
    const item = nextReorderCard(
      [card('This is my cup.', 0), card('This is my book.', 100)],
      learning('this', 'be', 'my', 'cup', 'book'),
      index,
    );
    expect(item?.card.sentence).toBe('This is my book.');
  });

  it('returns null when nothing qualifies', () => {
    expect(nextReorderCard([], {}, index)).toBeNull();
  });
});

describe('scrambleWords', () => {
  it('contains exactly the same words, just reordered', () => {
    const words = ['This', 'is', 'my', 'cup'];
    const scrambled = scrambleWords(words);
    expect([...scrambled].sort()).toEqual([...words].sort());
    expect(scrambled).not.toEqual(words);
  });

  it('a single word has nothing to scramble', () => {
    expect(scrambleWords(['Stop'])).toEqual(['Stop']);
  });
});
