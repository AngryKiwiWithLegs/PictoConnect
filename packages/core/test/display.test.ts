import { describe, expect, it } from 'vitest';
import { englishLevel, visibleTokens } from '../src/display';
import { judgeByRules } from '../src/match';
import { index } from './fixtures';

const frame = judgeByRules({ utteranceId: 'u', sentence: 'Please put this cup on the table.', lexicon: {}, index });
const shown = (level: 1 | 2 | 3) => [...visibleTokens(frame, level)].map((i) => frame.tokens[i]!.text);

describe('english on screen', () => {
  it('grows from one word to a phrase to the whole sentence', () => {
    expect(shown(1)).toEqual(['cup']);
    expect(shown(2)).toEqual(['put', 'this', 'cup', 'on', 'the']);
    expect(shown(3)).toHaveLength(frame.tokens.length);
  });

  it('shows the whole sentence when nothing stands out', () => {
    const none = judgeByRules({ utteranceId: 'u', sentence: 'That is a beautiful idea.', lexicon: {}, index });
    expect(visibleTokens(none, 1).size).toBe(none.tokens.length);
  });

  it('levels follow the number of words met', () => {
    expect(englishLevel({})).toBe(1);
    const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`w${i}`, 'learning']));
    expect(englishLevel(many)).toBe(2);
  });
});
