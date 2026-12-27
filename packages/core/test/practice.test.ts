import { describe, expect, it } from 'vitest';
import { buildChoices, nextPracticeItem, optionsFor, pickDistractors } from '../src/practice';
import { index } from './fixtures';
import type { Lexicon } from '../src/types';

const asset = (lemma: string) => index.byWord.get(lemma)![0]!;

describe('optionsFor', () => {
  it('starts at 2 choices and grows to 4 as the word is answered correctly more times', () => {
    expect(optionsFor(0)).toBe(2);
    expect(optionsFor(1)).toBe(3);
    expect(optionsFor(2)).toBe(4);
    expect(optionsFor(50)).toBe(4);
  });
});

describe('pickDistractors', () => {
  it('prefers a same-scene, same-concept picture (dog -> cat) over an unrelated one (car)', () => {
    const dog = asset('dog');
    const picks = pickDistractors(dog, 1, [...index.byId.values()]);
    expect(picks[0]!.id).toBe('cat');
  });

  it('never includes the target itself', () => {
    const dog = asset('dog');
    const picks = pickDistractors(dog, 8, [...index.byId.values()]);
    expect(picks.some((p) => p.id === dog.id)).toBe(false);
  });

  it('never offers the same drawing twice, or another picture for the same word', () => {
    const dog = { ...asset('dog'), svg: '<svg>dog</svg>' };
    const twin = { ...asset('cat'), id: 'dog-from-another-pack', words: ['puppy'], svg: '<svg>dog</svg>' };
    const poodle = { ...asset('cat'), id: 'poodle', words: ['dog'], svg: '<svg>poodle</svg>' };
    const cats = ['cat-1', 'cat-2'].map((id) => ({ ...asset('cat'), id, svg: '<svg>cat</svg>' }));
    expect(pickDistractors(dog, 5, [dog, twin, poodle, ...cats]).map((a) => a.svg)).toEqual(['<svg>cat</svg>']);
  });
});

describe('buildChoices', () => {
  it('always includes the target exactly once, with the requested total count', () => {
    const cup = asset('cup');
    const choices = buildChoices(cup, 4, [...index.byId.values()]);
    expect(choices).toHaveLength(4);
    expect(choices.filter((c) => c.id === cup.id)).toHaveLength(1);
  });
});

describe('nextPracticeItem', () => {
  it('picks a word still being learned over anything else', () => {
    const lexicon: Lexicon = {
      dog: { lemma: 'dog', state: 'learning', seen: 1, correct: 0, streak: 0, streakContexts: [], origin: 'session', lastSeenAt: 10 },
      cat: { lemma: 'cat', state: 'learning', seen: 1, correct: 0, streak: 0, streakContexts: [], origin: 'session', lastSeenAt: 5 },
    };
    const item = nextPracticeItem(lexicon, index, Date.now());
    // Least-recently-seen first: cat (5) before dog (10).
    expect(item?.lemma).toBe('cat');
    expect(item?.mode).toBe('learn');
  });

  it('returns null when there is nothing to practice yet', () => {
    expect(nextPracticeItem({}, index, Date.now())).toBeNull();
  });

  it('falls back to a mastered word whose review is due when nothing is actively being learned', () => {
    const past = Date.now() - 1000;
    const lexicon: Lexicon = {
      dog: {
        lemma: 'dog',
        state: 'mastered',
        seen: 5,
        correct: 5,
        streak: 3,
        streakContexts: ['a', 'b'],
        origin: 'ladder',
        nextReviewAt: past,
      },
    };
    const item = nextPracticeItem(lexicon, index, Date.now());
    expect(item?.lemma).toBe('dog');
    expect(item?.mode).toBe('review');
  });
});
