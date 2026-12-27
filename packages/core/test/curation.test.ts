import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CURATION } from '../src/curation';
import { EXPRESSIONS } from '../src/expressions';
import { bestAsset, buildIndex, judgeByRules, newWords, withAsset } from '../src/match';
import type { ContentPack } from '../src/types';

// The packs exactly as the app loads them (apps/mobile/src/content.ts).
const packs = ['dev-core', 'ngsl-core', 'newcomer-core', 'icons-all'].map(
  (id) => JSON.parse(readFileSync(new URL(`../../../content/packs/${id}/pack.json`, import.meta.url), 'utf8')) as ContentPack,
);
const index = buildIndex(packs, CURATION);
const show = (sentence: string) => judgeByRules({ utteranceId: 'u', sentence, lexicon: {}, index });

describe('curation', () => {
  it('only points at pictures the app ships', () => {
    const ids = [
      ...Object.values(CURATION.use),
      ...Object.values(CURATION.useAction),
      ...EXPRESSIONS.flatMap((e) => (e.picture ? [e.picture] : [])),
    ];
    expect(ids.filter((id) => !index.byId.has(id))).toEqual([]);
  });

  it('never shows a picture for a dropped word, and one picture for a chosen word', () => {
    for (const word of CURATION.drop) expect(bestAsset(word, index), word).toBeNull();
    for (const [word, id] of Object.entries({ ...CURATION.use, ...CURATION.useAction })) {
      expect(index.byWord.get(word)?.map((a) => a.id), word).toEqual([id]);
    }
  });

  it('leaves the packs themselves untouched', () => {
    const before = JSON.stringify(packs[1]!.assets.find((a) => a.id === 'ngsl-leg')!.words);
    buildIndex(packs, CURATION);
    expect(JSON.stringify(packs[1]!.assets.find((a) => a.id === 'ngsl-leg')!.words)).toBe(before);
  });

  it('does not let part of a picture name stand for something else', () => {
    for (const word of ['floor', 'speak', 'name', 'die', 'line', 'taking']) expect(bestAsset(word, index), word).toBeNull();
  });
});

describe('expressions', () => {
  it.each(["Sorry, I'm running late.", 'Can you give me a hand?', 'Take your time.', "It's a piece of cake.", 'Does your stomach hurt?'])(
    'shows no picture for %s',
    (sentence) => {
      const frame = show(sentence);
      expect(frame.assetId).toBeNull();
      expect(frame.highlight).toEqual([]);
    },
  );

  it.each([
    ['Turn right.', 'icons-right-arrow'],
    ["I'll pick you up at five.", 'automobile'],
    ["I'm running late for the bus.", 'bus'],
    ['I have a cold drink.', 'ngsl-cold-face'],
    ['Does your arm hurt?', 'ngsl-flexed-biceps'],
  ])('%s -> %s', (sentence, id) => {
    const frame = show(sentence);
    expect([frame.assetId, frame.secondaryAssetId]).toContain(id);
  });

  it('highlights every word of the expression and counts it as one new word', () => {
    const frame = show('Turn right.');
    expect(frame.tokens.filter((t) => t.role === 'highlight').map((t) => t.text)).toEqual(['Turn', 'right']);
    expect(newWords('Turn right.', index, {})).toEqual(['turn right']);
  });

  it('keeps its picture in the word list and when swapped back to', () => {
    expect(bestAsset('turn right', index)?.id).toBe('icons-right-arrow');
    const frame = show('The bank is on the right.');
    expect(withAsset(frame, 'icons-right-arrow', index, {}).highlight).toEqual(['on the right']);
  });
});

describe('everyday sentences', () => {
  const { cases } = JSON.parse(readFileSync(new URL('../../../eval/sentences.json', import.meta.url), 'utf8')) as {
    cases: { id: string; sentence: string; images: string[]; lexicon?: Record<string, 'unseen' | 'learning' | 'mastered'> }[];
  };
  it('shows a wrong picture for none of the labeled set', () => {
    const wrong = cases
      .filter((c) => !c.lexicon)
      .map((c) => ({ c, got: show(c.sentence).assetId }))
      .filter(({ c, got }) => got !== null && !c.images.includes(got))
      .map(({ c, got }) => `${c.sentence} -> ${got}`);
    expect(wrong).toEqual([]);
  });
});
