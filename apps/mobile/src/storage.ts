import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Card, Lexicon, SessionSummary } from '@pictoconnect/core';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

// Everything here stays on this phone. The learner's lexicon and cards belong
// to the learner and are never uploaded.

const KEY = {
  lexicon: '@pictoconnect.lexicon',
  cards: '@pictoconnect.cards',
  misses: '@pictoconnect.misses',
  sessions: '@pictoconnect.sessionSummaries',
  practiceOpens: '@pictoconnect.practiceOpens',
  cloudConsent: '@pictoconnect.cloudConsent',
  sttLatencies: '@pictoconnect.sttLatencies',
  seenDemo: '@pictoconnect.seenDemo',
} as const;

/**
 * Swap and missing-picture log (M1 roadmap): every "no_match" and every manual "Swap picture",
 * kept only on the tutor's phone, only the English sentence and the image
 * id — never anything about the learner. Exportable into a to-do list for
 * whoever adds pictures next.
 */
export interface Miss {
  at: number;
  sentence: string;
  kind: 'no_match' | 'swap';
  /** The picture the tutor swapped to, if any; null for a true no_match. */
  assetId: string | null;
}
const MAX_MISSES = 300;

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

export const loadLexicon = () => readJson<Lexicon>(KEY.lexicon, {});
export const saveLexicon = (lexicon: Lexicon) => writeJson(KEY.lexicon, lexicon);
export const loadCards = () => readJson<Card[]>(KEY.cards, []);
export const saveCards = (cards: Card[]) => writeJson(KEY.cards, cards);

export const loadMisses = () => readJson<Miss[]>(KEY.misses, []);
export async function recordMiss(miss: Omit<Miss, 'at'>) {
  const prev = await loadMisses();
  const next = [{ ...miss, at: Date.now() }, ...prev].slice(0, MAX_MISSES);
  await writeJson(KEY.misses, next);
  return next;
}
export const clearMisses = () => writeJson(KEY.misses, []);

// Success metrics (the plan's "Success metrics (draft)"): the learner-phone-local history that
// feeds packages/core/metrics.ts. Kept with the rest of the learner's own
// data — exported and deletable the same way (see MyData.tsx).
const MAX_SESSIONS = 200;
const MAX_PRACTICE_OPENS = 400;

export const loadSessionSummaries = () => readJson<SessionSummary[]>(KEY.sessions, []);
export async function recordSessionSummary(summary: SessionSummary) {
  const prev = await loadSessionSummaries();
  await writeJson(KEY.sessions, [summary, ...prev].slice(0, MAX_SESSIONS));
}

export const loadPracticeOpens = () => readJson<number[]>(KEY.practiceOpens, []);
export async function recordPracticeOpen(at: number) {
  const prev = await loadPracticeOpens();
  await writeJson(KEY.practiceOpens, [at, ...prev].slice(0, MAX_PRACTICE_OPENS));
}

// Privacy (the plan: "the data belongs to him and can be exported and deleted"): everything below is the
// learner's own copy of their own data — export hands it to them as a file
// they hold (via the share sheet, same as Misses.tsx), delete removes it
// from this phone outright. Neither one touches anything on a server,
// because nothing here was ever sent to one.

export async function exportAllLearnerData() {
  const [lexicon, cards, sessions, practiceOpens] = await Promise.all([
    loadLexicon(),
    loadCards(),
    loadSessionSummaries(),
    loadPracticeOpens(),
  ]);
  return { exportedAt: Date.now(), lexicon, cards, sessionSummaries: sessions, practiceOpens };
}

export async function deleteAllLearnerData() {
  await Promise.all([
    writeJson(KEY.lexicon, {}),
    writeJson(KEY.cards, []),
    writeJson(KEY.sessions, []),
    writeJson(KEY.practiceOpens, []),
    clearMisses(), // these hold sentences that were said in lessons
  ]);
  deleteFile(() => new Directory(Paths.document, 'Audio'));
}

/** A learner's spoken note, once a newer one has replaced it. */
export const deleteRecording = (uri: string) => deleteFile(() => new File(uri));

function deleteFile(target: () => File | Directory) {
  if (Platform.OS === 'web') return; // recordings live in memory there
  try {
    const it = target();
    if (it.exists) it.delete();
  } catch (err) {
    console.warn('could not delete a recording', err);
  }
}

// Minors and consent (the plan: "anything that must be processed in the cloud... the learner and guardian must clearly know and
// agree"): a one-time choice, asked before anything is ever sent off the
// phone. null = not asked yet (every cloud call stays off until it's set);
// false is a real, durable "no" — every cloud-touching net/ module checks
// this before its first request, every session, not just at app launch.
export const loadCloudConsent = () => readJson<boolean | null>(KEY.cloudConsent, null);
export const saveCloudConsent = (granted: boolean) => writeJson(KEY.cloudConsent, granted);

// Main classroom flow (the plan: "the delay from the tutor finishing to the picture appearing must be measured"): the tutor's own phone
// times each real mic-to-picture round trip (stop talking -> transcribed ->
// picture sent), kept here so Misses.tsx can show the actual number instead
// of assuming eval/run.ts's synthetic AI-only timing represents real use.
const MAX_LATENCIES = 200;
export const loadSttLatencies = () => readJson<number[]>(KEY.sttLatencies, []);
export async function recordSttLatency(ms: number) {
  const prev = await loadSttLatencies();
  await writeJson(KEY.sttLatencies, [ms, ...prev].slice(0, MAX_LATENCIES));
}

// Wordless demo animation for first use (the plan: "first use has no text tutorial... a short wordless demo
// animation"): shown once per phone, right after picking a role.
export const loadSeenDemo = () => readJson<boolean>(KEY.seenDemo, false);
export const saveSeenDemo = () => writeJson(KEY.seenDemo, true);
