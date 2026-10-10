import { describe, expect, it } from 'vitest';
import { applySignal, lexiconFromSnapshot, lexiconSnapshot, stateOf, type Signal } from '../src/lexicon';
import type { Lexicon } from '../src/types';

const H = 60 * 60 * 1000;
const run = (signals: Signal[], start: Lexicon = {}) => signals.reduce((lex, s) => applySignal(lex, s), start);

describe('mastery', () => {
  it('session response moves unseen to learning; silence-like "lost" does not', () => {
    expect(stateOf(run([{ kind: 'session', lemma: 'cup', response: 'lost', at: 0 }]), 'cup')).toBe('unseen');
    expect(stateOf(run([{ kind: 'session', lemma: 'cup', response: 'yes', at: 0 }]), 'cup')).toBe('learning');
    expect(stateOf(run([{ kind: 'session', lemma: 'cup', response: 'draw', at: 0 }]), 'cup')).toBe('learning');
  });

  it('session signals never make a word mastered', () => {
    const many: Signal[] = Array.from({ length: 20 }, (_, i) => ({ kind: 'session', lemma: 'cup', response: 'yes', at: i * 24 * H }));
    expect(stateOf(run(many), 'cup')).toBe('learning');
  });

  it('two-option answers never count toward mastery (1/8 chance of guessing 3 in a row)', () => {
    const lex = run([
      { kind: 'ladder', lemma: 'cup', correct: true, options: 2, context: 'a', at: 0 },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 2, context: 'b', at: 24 * H },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 2, context: 'c', at: 48 * H },
    ]);
    expect(stateOf(lex, 'cup')).toBe('learning');
    expect(lex.cup!.streak).toBe(0);
  });

  it('three correct >=3-option answers in different contexts over time -> mastered', () => {
    const lex = run([
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'pic1', at: 0 },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 4, context: 'pic2', at: 10 * H },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'pic1', at: 26 * H },
    ]);
    expect(stateOf(lex, 'cup')).toBe('mastered');
  });

  it('needs time between answers and more than one context', () => {
    const fast = run([
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'a', at: 0 },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'b', at: 1000 },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'c', at: 2000 },
    ]);
    expect(stateOf(fast, 'cup')).toBe('learning');
    const same = run([
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'a', at: 0 },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'a', at: 24 * H },
      { kind: 'ladder', lemma: 'cup', correct: true, options: 3, context: 'a', at: 48 * H },
    ]);
    expect(stateOf(same, 'cup')).toBe('learning');
  });

  it('wrong answer in review drops mastered back to learning; "I don\'t know" only resets the streak', () => {
    const mastered = lexiconFromSnapshot({ cup: 'mastered' });
    expect(stateOf(applySignal(mastered, { kind: 'ladder', lemma: 'cup', correct: false, options: 3, context: 'a', at: 0 }), 'cup')).toBe('learning');
    expect(stateOf(applySignal(mastered, { kind: 'unknown', lemma: 'cup', at: 0 }), 'cup')).toBe('mastered');
  });

  it('does not mutate the input lexicon', () => {
    const lex: Lexicon = {};
    applySignal(lex, { kind: 'session', lemma: 'cup', response: 'yes', at: 0 });
    expect(lex).toEqual({});
  });
});

describe('snapshot', () => {
  it('shares states only and leaves out unseen words', () => {
    const lex = run([
      { kind: 'session', lemma: 'cup', response: 'yes', at: 0 },
      { kind: 'session', lemma: 'dog', response: 'lost', at: 0 },
    ]);
    expect(lexiconSnapshot(lex)).toEqual({ cup: 'learning' });
  });
});
