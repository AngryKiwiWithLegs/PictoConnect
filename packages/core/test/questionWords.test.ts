import { describe, expect, it } from 'vitest';
import { nextQuestionWordRound, QUESTION_WORD_ASSETS } from '../src/questionWords';

describe('QUESTION_WORD_ASSETS', () => {
  it('covers exactly the 8 fixed question words, each with its own icon', () => {
    const words = QUESTION_WORD_ASSETS.map((a) => a.label).sort();
    expect(words).toEqual(['how', 'what', 'when', 'where', 'which', 'who', 'whose', 'why']);
    expect(QUESTION_WORD_ASSETS.every((a) => a.svg && a.svg.includes('<svg'))).toBe(true);
    expect(new Set(QUESTION_WORD_ASSETS.map((a) => a.id)).size).toBe(8);
  });
});

describe('nextQuestionWordRound', () => {
  it('always includes the target among the choices', () => {
    for (let i = 0; i < 20; i++) {
      const { target, choices } = nextQuestionWordRound(3);
      expect(choices.some((c) => c.id === target.id)).toBe(true);
    }
  });

  it('returns the requested number of choices, capped at the pool size', () => {
    expect(nextQuestionWordRound(3).choices).toHaveLength(3);
    expect(nextQuestionWordRound(20).choices).toHaveLength(QUESTION_WORD_ASSETS.length);
  });

  it('is deterministic given a fixed rand function', () => {
    const a = nextQuestionWordRound(3, () => 0.4);
    const b = nextQuestionWordRound(3, () => 0.4);
    expect(a).toEqual(b);
  });
});
