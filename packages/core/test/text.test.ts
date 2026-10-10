import { describe, expect, it } from 'vitest';
import { isQuestion, lemmaCandidates, lemmatize, tokenize } from '../src/text';

describe('tokenize', () => {
  it('keeps words and punctuation, strips contractions into base', () => {
    const t = tokenize("What's this? It's Tom's cup.");
    expect(t.map((x) => x.text)).toEqual(["What's", 'this', '?', "It's", "Tom's", 'cup', '.']);
    expect(t[0]!.base).toBe('what');
    expect(t[3]!.base).toBe('it');
    expect(t[4]!.base).toBe('tom');
  });

  it('keeps hyphenated words and curly apostrophes together', () => {
    const t = tokenize('Your t-shirt isn’t here');
    expect(t.map((x) => x.lower)).toEqual(['your', 't-shirt', "isn't", 'here']);
    expect(t[2]!.base).toBe('is');
  });
});

describe('lemmatize', () => {
  const known = new Set(['apple', 'bus', 'run', 'baby', 'write', 'tooth', 'glass', 'shop', 'eat']);
  const k = (w: string) => known.has(w);
  it.each([
    ['apples', 'apple'],
    ['buses', 'bus'],
    ['running', 'run'],
    ['babies', 'baby'],
    ['writing', 'write'],
    ['teeth', 'tooth'],
    ['glass', 'glass'],
    ['shopping', 'shop'],
    ['ate', 'eat'],
  ])('%s -> %s', (word, lemma) => {
    expect(lemmatize(word, k)).toBe(lemma);
  });

  it('falls back to irregular form or the word itself', () => {
    expect(lemmatize('went', () => false)).toBe('go');
    expect(lemmatize('zebras', () => false)).toBe('zebras');
  });

  it('lists the literal word first', () => {
    expect(lemmaCandidates('stopped')[0]).toBe('stopped');
    expect(lemmaCandidates('stopped')).toContain('stop');
  });
});

describe('isQuestion', () => {
  it.each([
    ['Is this your bag?', true],
    ['is this your bag', true],
    ['where is the bus stop', true],
    ['This is my cup.', false],
    ['Sit down please', false],
  ])('%s -> %s', (s, q) => {
    expect(isQuestion(s)).toBe(q);
  });
});
