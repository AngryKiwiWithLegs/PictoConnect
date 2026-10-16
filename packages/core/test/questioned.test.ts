import { describe, expect, it } from 'vitest';
import { buildQuestioned } from '../src/questioned';
import type { Asset } from '../src/types';

const cup: Asset = {
  id: 'cup', kind: 'image', label: 'cup', words: ['cup'], concept: 'object', scenes: ['food'],
  targets: [], source: { origin: 't', license: 't' }, styleVersion: 'v1', review: 'approved',
};
const cat: Asset = { ...cup, id: 'cat', label: 'cat', words: ['cat'], scenes: ['animals'] };
const dog: Asset = { ...cup, id: 'dog', label: 'dog', words: ['dog'], scenes: ['animals'] };
const all = [cup, cat, dog];

describe('buildQuestioned', () => {
  it('shows the real picture and marks it a match when the coin flip says so', () => {
    const q = buildQuestioned('dog', dog, all, () => 0.1);
    expect(q).toEqual({ lemma: 'dog', shown: dog, isMatch: true });
  });

  it('shows a distractor and marks it not a match on the other half of the flip', () => {
    const q = buildQuestioned('dog', dog, all, () => 0.9);
    expect(q.isMatch).toBe(false);
    expect(q.shown.id).not.toBe('dog');
  });

  it('falls back to the real picture (and isMatch=true) if no distractor exists', () => {
    const q = buildQuestioned('dog', dog, [dog], () => 0.9);
    expect(q).toEqual({ lemma: 'dog', shown: dog, isMatch: true });
  });
});
