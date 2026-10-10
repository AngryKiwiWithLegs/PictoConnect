// What the learner's phone keeps from a session: lexicon signals and cards.
// Runs only on the learner's phone; nothing here is sent anywhere.

import type { Signal } from './lexicon';
import type { Envelope, SessionState } from './protocol';
import type { Card } from './types';

/** Signals produced by one learner event, judged against the state before it. */
export function signalsFor(before: SessionState, env: Envelope): Signal[] {
  if (env.from !== 'learner') return [];
  const e = env.event;
  let utteranceId: string | null;
  let response: Extract<Signal, { kind: 'session' }>['response'];
  let only: string | null = null;
  switch (e.type) {
    case 'response':
      utteranceId = e.utteranceId;
      response = e.value;
      break;
    case 'tap':
      utteranceId = e.utteranceId;
      response = 'tap';
      only = e.lemma;
      break;
    case 'stroke':
      utteranceId = before.current;
      response = 'draw';
      break;
    default:
      return [];
  }
  const frame = utteranceId ? before.frames[utteranceId] : undefined;
  if (!frame) return [];
  const lemmas = only ? frame.highlight.filter((l) => l === only) : frame.highlight;
  return lemmas.map((lemma) => ({ kind: 'session', lemma, response, at: env.at }));
}

/** Every sentence that got a picture becomes a practice card (class cards saved automatically). */
export function cardFor(state: SessionState, utteranceId: string, sessionId: string, now: number): Card | null {
  const frame = state.frames[utteranceId];
  if (!frame?.assetId) return null;
  return {
    id: `${sessionId}:${utteranceId}`,
    sessionId,
    assetId: frame.assetId,
    sentence: frame.sentence,
    highlight: frame.highlight,
    circle: frame.circle,
    createdAt: now,
  };
}
