import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Card, Lexicon, Role } from '@briladder/core';

// Everything here stays on this phone. The learner's lexicon and cards belong
// to the learner and are never uploaded.

const KEY = {
  role: 'briladder.role',
  lexicon: 'briladder.lexicon',
  cards: 'briladder.cards',
} as const;

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can fail (private browser window); the session still works.
  }
}

export const loadRole = () => readJson<Role | null>(KEY.role, null);
export const saveRole = (role: Role | null) => writeJson(KEY.role, role);
export const loadLexicon = () => readJson<Lexicon>(KEY.lexicon, {});
export const saveLexicon = (lexicon: Lexicon) => writeJson(KEY.lexicon, lexicon);
export const loadCards = () => readJson<Card[]>(KEY.cards, []);
export const saveCards = (cards: Card[]) => writeJson(KEY.cards, cards);
