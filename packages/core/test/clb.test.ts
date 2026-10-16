import { describe, expect, it } from 'vitest';
import { estimateClb, tagClb } from '../src/clb';

describe('estimateClb', () => {
  it('sorts a core-survival-scene object to level 1', () => {
    expect(estimateClb({ label: 'cup', concept: 'object', scenes: ['food'] })).toBe(1);
  });

  it('sorts a secondary-scene object to level 2', () => {
    expect(estimateClb({ label: 'bus', concept: 'object', scenes: ['transit'] })).toBe(2);
  });

  it('sorts feelings and other to level 3, even in a core scene', () => {
    expect(estimateClb({ label: 'worried', concept: 'feeling', scenes: ['home'] })).toBe(3);
    expect(estimateClb({ label: 'thing', concept: 'other', scenes: [] })).toBe(3);
  });

  it('sorts an action in a core scene to 2, not 1 (needs more language to use)', () => {
    expect(estimateClb({ label: 'drink', concept: 'action', scenes: ['food'] })).toBe(2);
  });

  it('never lets a multi-word label count as the most basic level', () => {
    expect(estimateClb({ label: 'take the bus', concept: 'object', scenes: ['home'] })).toBe(2);
  });

  it('falls back to 3 for a concrete thing with no recognized scene', () => {
    expect(estimateClb({ label: 'gadget', concept: 'object', scenes: ['imaginary'] })).toBe(3);
  });
});

describe('tagClb', () => {
  it('attaches a clb field without mutating the input', () => {
    const asset = { label: 'cup', concept: 'object' as const, scenes: ['food'] };
    const tagged = tagClb(asset);
    expect(tagged.clb).toBe(1);
    expect('clb' in asset).toBe(false);
  });
});
