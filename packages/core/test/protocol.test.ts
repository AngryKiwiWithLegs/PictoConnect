import { describe, expect, it } from 'vitest';
import { cardFor, signalsFor } from '../src/learning';
import { judgeByRules } from '../src/match';
import { currentFrame, emptySession, isSessionEvent, learnerResponse, reduceSession, type Envelope, type Role, type SessionEvent } from '../src/protocol';
import { index } from './fixtures';

let seq = 0;
const env = (from: Role, event: SessionEvent): Envelope => ({ seq: ++seq, from, at: 1000 + seq, event });
const fold = (envs: Envelope[]) => envs.reduce(reduceSession, emptySession());
const frame = judgeByRules({ utteranceId: 'u1', sentence: 'This is my cup.', lexicon: {}, index });

describe('reduceSession', () => {
  it('both phones reach the same state from the same stream', () => {
    const stream = [
      env('tutor', { type: 'utterance', id: 'e1', utteranceId: 'u1', text: 'This is my cup.' }),
      env('tutor', { type: 'frame', id: 'e2', frame }),
      env('learner', { type: 'response', id: 'e3', utteranceId: 'u1', value: 'yes' }),
    ];
    const a = fold(stream);
    const b = fold(stream);
    expect(currentFrame(a)?.assetId).toBe('cup-with-straw');
    expect(learnerResponse(a, 'u1')).toBe('yes');
    expect({ ...a, seen: [...a.seen] }).toEqual({ ...b, seen: [...b.seen] });
  });

  it('ignores an event it already applied optimistically, but advances seq', () => {
    const e: SessionEvent = { type: 'clear', id: 'dup' };
    let s = reduceSession(emptySession(), { seq: 0, from: 'tutor', at: 0, event: e });
    const before = s;
    s = reduceSession(s, { seq: 7, from: 'tutor', at: 0, event: e });
    expect(s.lastSeq).toBe(7);
    expect(s.strokes).toBe(before.strokes);
  });

  it('a late AI frame does not override the picture the tutor swapped in', () => {
    const s = fold([
      env('tutor', { type: 'frame', id: 'f1', frame }),
      env('tutor', { type: 'swap', id: 's1', frame: { ...frame, assetId: 'hot-beverage' } }),
      env('tutor', { type: 'frame', id: 'f2', frame: { ...frame, source: 'ai', assetId: 'glass-of-milk' } }),
    ]);
    expect(currentFrame(s)?.assetId).toBe('hot-beverage');
  });

  it('undo removes the last line, whoever drew it; clear removes all', () => {
    const s = fold([
      env('learner', { type: 'stroke', id: 'a', strokeId: 'L1', points: [0, 0, 1, 1] }),
      env('tutor', { type: 'stroke', id: 'b', strokeId: 'T1', points: [0, 1, 1, 0] }),
      env('learner', { type: 'stroke', id: 'c', strokeId: 'L2', points: [0.5, 0.5, 0.6, 0.6] }),
      env('tutor', { type: 'undo', id: 'd' }),
    ]);
    expect(s.strokes.map((x) => x.strokeId)).toEqual(['L1', 'T1']);
    expect(reduceSession(s, env('tutor', { type: 'clear', id: 'e' })).strokes).toEqual([]);
  });

  it('on one shared phone, an answer counts and a line keeps the colour of the pen that drew it', () => {
    const s = fold([
      env('tutor', { type: 'frame', id: 'o1', frame }),
      env('tutor', { type: 'response', id: 'o2', utteranceId: 'u1', value: 'no' }),
      env('tutor', { type: 'stroke', id: 'o3', strokeId: 'k1', points: [0, 0, 1, 1], by: 'learner' }),
    ]);
    expect(learnerResponse(s, 'u1')).toBe('no');
    expect(s.strokes[0]!.from).toBe('learner');
  });

  it('a late frame for an older sentence does not pull the screen back', () => {
    const s = fold([
      env('tutor', { type: 'utterance', id: 'x1', utteranceId: 'u1', text: 'This is my cup.' }),
      env('tutor', { type: 'utterance', id: 'x2', utteranceId: 'u2', text: 'Open the door.' }),
      env('tutor', { type: 'frame', id: 'x3', frame: { ...frame, source: 'ai' } }),
    ]);
    expect(s.current).toBe('u2');
    expect(s.frames.u1?.source).toBe('ai');
  });

  it('records the newest response from either phone', () => {
    const s = fold([env('tutor', { type: 'response', id: 'r9', utteranceId: 'u1', value: 'lost' })]);
    expect(s.lastResponse).toMatchObject({ from: 'tutor', value: 'lost', utteranceId: 'u1' });
  });

  it('validates wire events', () => {
    expect(isSessionEvent({ type: 'clear', id: 'x' })).toBe(true);
    expect(isSessionEvent({ type: 'snap', id: 'x' })).toBe(true);
    expect(isSessionEvent({ type: 'confirm_ask', id: 'x' })).toBe(true);
    expect(isSessionEvent({ type: 'confirm_pick', id: 'x' })).toBe(true);
    expect(isSessionEvent({ type: 'nope', id: 'x' })).toBe(false);
    expect(isSessionEvent({ type: 'clear' })).toBe(false);
    expect(isSessionEvent(null)).toBe(false);
  });

  it('tutor\'s live photo: a snap asset lands in snapAssets, keyed by its own id, for both phones', () => {
    const snapAsset = {
      id: 'snap-1',
      kind: 'image' as const,
      label: 'window',
      words: ['window'],
      concept: 'object' as const,
      scenes: [],
      targets: [{ label: 'window', box: { x: 0, y: 0, w: 1, h: 1 } }],
      source: { origin: 'camera', license: 'n/a' },
      styleVersion: 'snap-v1',
      review: 'pending' as const,
      uri: 'data:image/jpeg;base64,/9k=',
    };
    const s = fold([env('tutor', { type: 'snap', id: 'sn1', asset: snapAsset })]);
    expect(s.snapAssets['snap-1']).toEqual(snapAsset);
  });

  it('confirm by pointing: judges the pick against the frame\'s real asset, not the learner\'s say-so', () => {
    const base = fold([env('tutor', { type: 'frame', id: 'f1', frame }), env('tutor', { type: 'confirm_ask', id: 'c1', utteranceId: 'u1', choices: ['cup-with-straw', 'hot-beverage', 'glass-of-milk'] })]);
    expect(base.lastConfirmAsk).toMatchObject({ utteranceId: 'u1', choices: ['cup-with-straw', 'hot-beverage', 'glass-of-milk'] });

    const right = reduceSession(base, env('learner', { type: 'confirm_pick', id: 'p1', utteranceId: 'u1', assetId: 'cup-with-straw' }));
    expect(right.lastConfirmResult).toMatchObject({ utteranceId: 'u1', pickedAssetId: 'cup-with-straw', correct: true });

    const wrong = reduceSession(base, env('learner', { type: 'confirm_pick', id: 'p2', utteranceId: 'u1', assetId: 'hot-beverage' }));
    expect(wrong.lastConfirmResult).toMatchObject({ utteranceId: 'u1', pickedAssetId: 'hot-beverage', correct: false });
  });
});

describe('learner side', () => {
  const base = fold([
    env('tutor', { type: 'utterance', id: 'e1', utteranceId: 'u1', text: 'This is my cup.' }),
    env('tutor', { type: 'frame', id: 'e2', frame }),
  ]);

  it('turns real reactions to highlighted words into session signals', () => {
    expect(signalsFor(base, env('learner', { type: 'response', id: 'r', utteranceId: 'u1', value: 'yes' }))).toEqual([
      expect.objectContaining({ kind: 'session', lemma: 'cup', response: 'yes' }),
    ]);
    expect(signalsFor(base, env('learner', { type: 'tap', id: 't', utteranceId: 'u1', lemma: 'my', slow: false }))).toEqual([]);
    // One phone holds both sides now, so a reaction counts no matter which
    // role the envelope carries — filtering on `from` would mean nothing was
    // ever learned (see signalsFor's own note).
    expect(signalsFor(base, env('tutor', { type: 'response', id: 'r2', utteranceId: 'u1', value: 'yes' }))).toEqual([
      expect.objectContaining({ kind: 'session', lemma: 'cup', response: 'yes' }),
    ]);
    expect(signalsFor(base, env('learner', { type: 'stroke', id: 's', strokeId: 'x', points: [] }))).toEqual([
      expect.objectContaining({ lemma: 'cup', response: 'draw' }),
    ]);
  });

  it('confirm by pointing: a correct point counts as "yes", a wrong one as "no" — never trusting a self-reported ✓', () => {
    expect(signalsFor(base, env('learner', { type: 'confirm_pick', id: 'cp1', utteranceId: 'u1', assetId: 'cup-with-straw' }))).toEqual([
      expect.objectContaining({ kind: 'session', lemma: 'cup', response: 'yes' }),
    ]);
    expect(signalsFor(base, env('learner', { type: 'confirm_pick', id: 'cp2', utteranceId: 'u1', assetId: 'hot-beverage' }))).toEqual([
      expect.objectContaining({ kind: 'session', lemma: 'cup', response: 'no' }),
    ]);
  });

  it('saves a card for a sentence with a picture', () => {
    expect(cardFor(base, 'u1', 'sess', 5)).toMatchObject({ assetId: 'cup-with-straw', highlight: ['cup'], sentence: 'This is my cup.' });
    expect(cardFor(base, 'missing', 'sess', 5)).toBeNull();
  });
});
