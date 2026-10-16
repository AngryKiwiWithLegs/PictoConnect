// Sentence building (the plan's "practice steps" #6, M3 roadmap): put a short, already-heard
// sentence's words back in order. Picks from the learner's own cards — real
// sentences the tutor actually said — never an invented one.

import type { PackIndex } from './match';
import { lemmatize, tokenize } from './text';
import type { Card, Lexicon } from './types';

export interface ReorderItem {
  card: Card;
  /** Original-case words in correct order, punctuation stripped. */
  words: string[];
}

/**
 * A card whose sentence's content words are all already at least 'learning'
 * — bridging: never ask "which word is this" and "what order do
 * they go in" at the same time. Only short sentences (2-6 words) count as a
 * reordering exercise; anything longer is testing memory, not language.
 */
export function nextReorderCard(cards: Card[], lexicon: Lexicon, index: PackIndex): ReorderItem | null {
  const known = (w: string) => index.byWord.has(w) || w in lexicon;
  const sorted = [...cards].sort((a, b) => b.createdAt - a.createdAt);
  for (const card of sorted) {
    const words = tokenize(card.sentence).filter((t) => t.isWord);
    if (words.length < 2 || words.length > 6) continue;
    const allKnown = words.every((t) => {
      const lemma = lemmatize(t.base, known);
      return (lexicon[lemma]?.state ?? 'unseen') !== 'unseen';
    });
    if (!allKnown) continue;
    return { card, words: words.map((t) => t.text) };
  }
  return null;
}

/** A shuffled order that's never identical to the original (for words.length > 1); bounded, never infinite. */
export function scrambleWords(words: string[], rand: () => number = Math.random): string[] {
  if (words.length < 2) return [...words];
  let out = words;
  for (let attempt = 0; attempt < 20; attempt++) {
    out = [...words];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    if (!out.every((w, i) => w === words[i])) return out;
  }
  return out;
}
