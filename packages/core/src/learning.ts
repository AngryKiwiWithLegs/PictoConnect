// What the phone keeps from a session: lexicon signals and cards. Nothing
// here is sent anywhere.

import type { Signal } from './lexicon';
import type { Envelope, SessionState } from './protocol';
import type { Card } from './types';

/**
 * Signals produced by one event, judged against the state before it.
 *
 * Only ever reacts to the four things the learner physically does — answering
 * ✓ ✗ Didn't get it, tapping a word to hear it, pointing at a picture, drawing — so it
 * no longer matters which `from` the envelope carries. That filter existed
 * when the learner had a phone of their own; with both people sharing one
 * phone every reaction on it is the learner's by definition, and filtering on
 * `from` would mean nothing was ever learned at all.
 */
export function signalsFor(before: SessionState, env: Envelope): Signal[] {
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
    case 'confirm_pick': {
      // Confirm by pointing: judged against the frame's real asset, not self-reported —
      // the whole point is to catch a "yes" that was really politeness or
      // anxiety, not understanding.
      utteranceId = e.utteranceId;
      const picked = before.frames[e.utteranceId];
      response = picked && picked.assetId === e.assetId ? 'yes' : 'no';
      break;
    }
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
