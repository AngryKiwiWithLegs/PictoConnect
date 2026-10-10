// Session protocol between the two phones (the class message format and sync interface).
// Every action is one small event with its own id. The relay stamps a sequence
// number and broadcasts it; both phones fold the same stream through
// reduceSession(), so they always show the same thing. The protocol does not
// care how events travel (cloud relay today, same Wi-Fi or Bluetooth later).

import type { Frame } from './match';
import type { MasteryState } from './types';

export const PROTOCOL_VERSION = 1;

export type Role = 'tutor' | 'learner';
export type Response = 'yes' | 'no' | 'lost';

export type SessionEvent =
  /** Learner -> tutor on join: word states only, discarded when the session ends. */
  | { type: 'lexicon'; id: string; states: Record<string, MasteryState> }
  | { type: 'utterance'; id: string; utteranceId: string; text: string }
  | { type: 'frame'; id: string; frame: Frame }
  /** "Swap picture" or a picture the tutor picked by hand; kept apart from 'frame' as the swap record. */
  | { type: 'swap'; id: string; frame: Frame }
  /** Tap on the circle or a word: both phones speak it, flash the circle and vibrate. */
  | { type: 'tap'; id: string; utteranceId: string; lemma: string | null; slow: boolean }
  | { type: 'response'; id: string; utteranceId: string; value: Response }
  /** Learner puts a "?" on the picture. */
  | { type: 'ask'; id: string; utteranceId: string }
  /** One finished pen stroke; points are normalized x,y pairs, flattened. */
  | { type: 'stroke'; id: string; strokeId: string; points: number[] }
  | { type: 'undo'; id: string }
  | { type: 'clear'; id: string }
  /** Learner says something with the "I want to say" board. */
  | { type: 'say'; id: string; assetId: string | null; text: string }
  | { type: 'pause'; id: string; paused: boolean };

/** An event as delivered by the relay. */
export interface Envelope {
  seq: number;
  from: Role;
  at: number;
  event: SessionEvent;
}

export type ClientMessage =
  | { t: 'create'; v: number }
  | { t: 'join'; v: number; room: string; role: Role; peerId?: string }
  | { t: 'event'; event: SessionEvent };

export type ServerMessage =
  | { t: 'joined'; room: string; role: Role; peerId: string; log: Envelope[]; peers: Role[] }
  | { t: 'event'; env: Envelope }
  | { t: 'peers'; peers: Role[] }
  | { t: 'error'; code: 'bad_version' | 'no_room' | 'room_full' | 'bad_message'; message: string };

export interface Stroke {
  strokeId: string;
  from: Role;
  points: number[];
}

export interface TapMark {
  seq: number;
  from: Role;
  utteranceId: string;
  lemma: string | null;
  slow: boolean;
}

export interface ResponseMark {
  seq: number;
  from: Role;
  value: Response;
}

export interface SessionState {
  lastSeq: number;
  /** Applied event ids, so an optimistic local event is not applied twice. */
  seen: Set<string>;
  utterances: { utteranceId: string; text: string; seq: number }[];
  frames: Record<string, Frame>;
  current: string | null;
  responses: Record<string, ResponseMark[]>;
  /** The newest ✓ / ✗ / Didn't get it from either phone, a new object per press. */
  lastResponse: (ResponseMark & { utteranceId: string }) | null;
  asks: Record<string, boolean>;
  strokes: Stroke[];
  lastTap: TapMark | null;
  lastSay: { seq: number; assetId: string | null; text: string } | null;
  paused: boolean;
  learnerStates: Record<string, MasteryState> | null;
}

export function emptySession(): SessionState {
  return {
    lastSeq: 0,
    seen: new Set(),
    utterances: [],
    frames: {},
    current: null,
    responses: {},
    lastResponse: null,
    asks: {},
    strokes: [],
    lastTap: null,
    lastSay: null,
    paused: false,
    learnerStates: null,
  };
}

/** Pure reducer; returns a new state. Duplicate event ids are ignored. */
export function reduceSession(state: SessionState, env: Envelope): SessionState {
  const { event } = env;
  if (state.seen.has(event.id)) {
    return env.seq > state.lastSeq ? { ...state, lastSeq: env.seq } : state;
  }
  const s: SessionState = { ...state, seen: new Set(state.seen).add(event.id), lastSeq: Math.max(state.lastSeq, env.seq) };

  switch (event.type) {
    case 'lexicon':
      s.learnerStates = event.states;
      break;
    case 'utterance':
      s.utterances = [...s.utterances, { utteranceId: event.utteranceId, text: event.text, seq: env.seq }];
      s.current = event.utteranceId;
      break;
    case 'frame': {
      const prev = s.frames[event.frame.utteranceId];
      // A late AI frame must not undo a picture the tutor already chose by hand.
      if (prev?.source === 'tutor' && event.frame.source === 'ai') break;
      s.frames = { ...s.frames, [event.frame.utteranceId]: event.frame };
      // A slow AI answer for an older sentence must not pull the screen back to it.
      if (!s.utterances.length || s.utterances[s.utterances.length - 1]!.utteranceId === event.frame.utteranceId) {
        s.current = event.frame.utteranceId;
      }
      break;
    }
    case 'swap':
      if (!s.frames[event.frame.utteranceId]) break;
      s.frames = { ...s.frames, [event.frame.utteranceId]: { ...event.frame, source: 'tutor' } };
      break;
    case 'tap':
      s.lastTap = { seq: env.seq, from: env.from, utteranceId: event.utteranceId, lemma: event.lemma, slow: event.slow };
      break;
    case 'response': {
      const mark: ResponseMark = { seq: env.seq, from: env.from, value: event.value };
      s.responses = { ...s.responses, [event.utteranceId]: [...(s.responses[event.utteranceId] ?? []), mark] };
      s.lastResponse = { ...mark, utteranceId: event.utteranceId };
      break;
    }
    case 'ask':
      s.asks = { ...s.asks, [event.utteranceId]: !s.asks[event.utteranceId] };
      break;
    case 'stroke':
      s.strokes = [...s.strokes, { strokeId: event.strokeId, from: env.from, points: event.points }];
      break;
    case 'undo': {
      const at = findLastIndex(s.strokes, (st) => st.from === env.from);
      if (at >= 0) s.strokes = [...s.strokes.slice(0, at), ...s.strokes.slice(at + 1)];
      break;
    }
    case 'clear':
      s.strokes = [];
      break;
    case 'say':
      s.lastSay = { seq: env.seq, assetId: event.assetId, text: event.text };
      break;
    case 'pause':
      s.paused = event.paused;
      break;
  }
  return s;
}

function findLastIndex<T>(list: T[], pred: (item: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i--) if (pred(list[i]!)) return i;
  return -1;
}

export function currentFrame(state: SessionState): Frame | null {
  return state.current ? (state.frames[state.current] ?? null) : null;
}

/** Latest learner response to an utterance, if any. */
export function learnerResponse(state: SessionState, utteranceId: string): Response | null {
  const list = (state.responses[utteranceId] ?? []).filter((r) => r.from === 'learner');
  return list.length ? list[list.length - 1]!.value : null;
}

/** Random id that is unique enough for one session; no crypto dependency. */
export function newId(prefix = ''): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** Basic shape check for anything arriving over the wire. */
export function isSessionEvent(value: unknown): value is SessionEvent {
  if (!value || typeof value !== 'object') return false;
  const v = value as { type?: unknown; id?: unknown };
  return typeof v.type === 'string' && typeof v.id === 'string' && v.id.length > 0 && v.id.length <= 64 && EVENT_TYPES.has(v.type);
}

const EVENT_TYPES = new Set<string>([
  'lexicon', 'utterance', 'frame', 'swap', 'tap', 'response', 'ask', 'stroke', 'undo', 'clear', 'say', 'pause',
]);
