import { describe, expect, it } from 'vitest';
import { lexiconFromSnapshot } from '../src/lexicon';
import { judgeByRules, newWords, nextCandidate, withAsset } from '../src/match';
import { index } from './fixtures';

const judge = (sentence: string, states: Record<string, 'learning' | 'mastered'> = {}) =>
  judgeByRules({ utteranceId: 'u1', sentence, lexicon: lexiconFromSnapshot(states), index });

describe('judgeByRules', () => {
  it('highlights the one new picturable word and picks its picture', () => {
    const f = judge('This is my cup.');
    expect(f.highlight).toEqual(['cup']);
    expect(f.assetId).toBe('cup-with-straw');
    expect(f.circle?.label).toBe('cup');
    expect(f.fallback).toBe('none');
    expect(f.tokens.find((t) => t.text === 'cup')?.role).toBe('highlight');
    expect(f.tokens.find((t) => t.text === 'This')?.role).toBe('dim');
    expect(f.tokens.find((t) => t.text === '.')?.role).toBe('punct');
  });

  it('highlights at most one word by default and prefers concrete things', () => {
    const f = judge('I eat an apple.');
    expect(f.highlight).toEqual(['apple']);
    expect(f.assetId).toBe('red-apple');
    expect(f.candidates).toContain('fork-and-knife-with-plate');
  });

  it('picks a secondary concept\'s picture as a corner hint, not just the primary object (the plan: "I like apples" shouldn\'t show only an apple)', () => {
    const f = judge('I eat an apple.');
    expect(f.secondaryAssetId).toBe('fork-and-knife-with-plate');
    const g = judge('I like apples.');
    expect(g.assetId).toBe('red-apple');
    expect(g.secondaryAssetId).toBe('red-heart');
  });

  it('has no secondary hint when the sentence is only about one kind of thing', () => {
    const f = judge('This is my cup.');
    expect(f.secondaryAssetId).toBeNull();
  });

  it('allows two when asked, never more', () => {
    const f = judgeByRules({ utteranceId: 'u', sentence: 'The dog and the cat and the bus.', lexicon: {}, index, maxHighlights: 2 });
    expect(f.highlight).toHaveLength(2);
  });

  it('skips mastered words and hints learning ones', () => {
    const f = judge('Do you want water or milk?', { water: 'mastered' });
    expect(f.highlight).toEqual(['milk']);
    expect(f.assetId).toBe('glass-of-milk');
    expect(f.isQuestion).toBe(true);
    const g = judge('Do you want water or milk?', { water: 'learning', milk: 'mastered' });
    expect(g.highlight).toEqual([]);
    expect(g.tokens.find((t) => t.text === 'water')?.role).toBe('hint');
    expect(g.assetId).toBe('potable-water');
  });

  it('treats question words as symbols', () => {
    const f = judge('Where is the bus stop?');
    expect(f.tokens.find((t) => t.text === 'Where')?.role).toBe('question');
    expect(f.highlight).toEqual(['bus stop']);
    expect(f.assetId).toBe('bus-stop');
    expect(f.tokens.filter((t) => t.role === 'highlight').map((t) => t.text)).toEqual(['bus', 'stop']);
  });

  it('handles plurals and verb forms', () => {
    expect(judge('Two buses are coming.').assetId).toBe('bus');
    expect(judge('My teeth hurt.').highlight).toEqual(['tooth']);
    expect(judge('He is running.').assetId).toBe('person-running');
  });

  it('returns no_match rather than guessing', () => {
    const f = judge('That is a beautiful idea.');
    expect(f.assetId).toBeNull();
    expect(f.fallback).toBe('no_match');
    expect(f.highlight).toEqual([]);
  });
});

describe('swap', () => {
  it('cycles candidates and keeps the circle on the highlighted word', () => {
    const f = judge('I eat an apple.');
    const next = nextCandidate(f)!;
    expect(next).not.toBe(f.assetId);
    const g = withAsset(f, next, index, {});
    expect(g.assetId).toBe(next);
    expect(g.source).toBe('tutor');
    expect(nextCandidate({ ...f, candidates: [f.assetId!] })).toBeNull();
  });
});

describe('swap keeps word and picture together', () => {
  it('moves the highlight to the word the new picture shows', () => {
    const f = judge('Do you want water or milk?');
    expect(f.highlight).toEqual(['water']);
    const g = withAsset(f, 'glass-of-milk', index, {});
    expect(g.highlight).toEqual(['milk']);
    expect(g.circle?.label).toBe('milk');
    expect(g.tokens.find((t) => t.text === 'milk')?.role).toBe('highlight');
    expect(g.tokens.find((t) => t.text === 'water')?.role).toBe('dim');
  });

  it('keeps the highlight when the new picture shows the same word', () => {
    const f = judge('I eat an apple.');
    expect(withAsset(f, 'red-apple', index, {}).highlight).toEqual(['apple']);
  });
});

describe('"X of Y" teaches Y, not the container', () => {
  it('user feedback: "a cup of coffee" is about the coffee', () => {
    const f = judge('Can I have a cup of coffee?');
    expect(f.highlight).toEqual(['coffee']);
    expect(f.assetId).toBe('hot-beverage');
  });

  it('keeps the container reachable when the thing it holds has no picture', () => {
    // "zzz" is in no pack, so there is nothing better to fall back to and the
    // cup must still carry the sentence rather than leaving it blank.
    const f = judge('Can I have a cup of zzz?');
    expect(f.assetId).toBe('cup-with-straw');
  });

  it('leaves an ordinary noun alone — only the one before "of" is demoted', () => {
    expect(judge('This is my cup.').highlight).toEqual(['cup']);
  });
});

describe('newWords', () => {
  it('counts only unseen content words, so sentence frames count as their blank', () => {
    expect(newWords('This is a cup.', index, {})).toEqual(['cup']);
    expect(newWords('This is a cup.', index, lexiconFromSnapshot({ cup: 'learning' }))).toEqual([]);
    expect(newWords('Where is the bus stop?', index, {})).toEqual(['bus stop']);
  });
});
