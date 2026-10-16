import { describe, expect, it } from 'vitest';
import { buildSnapMessages, parseSnapOutput } from '../src/snap';

describe('parseSnapOutput', () => {
  it('parses a well-formed answer', () => {
    const r = parseSnapOutput('{"label":"window","words":["window","glass"],"concept":"object","box":{"x":0.1,"y":0.2,"w":0.5,"h":0.4}}');
    expect(r).toEqual({ label: 'window', words: ['window', 'glass'], concept: 'object', circle: { x: 0.1, y: 0.2, w: 0.5, h: 0.4 } });
  });

  it('an empty label means the photo could not be labeled, not a crash', () => {
    expect(parseSnapOutput('{"label":"","words":[],"concept":"object","box":null}')).toBeNull();
  });

  it('always includes the label in words, even if the model left it out', () => {
    const r = parseSnapOutput('{"label":"cup","words":["drink"],"concept":"object","box":null}');
    expect(r?.words).toContain('cup');
  });

  it('falls back to "object" for an invalid or missing concept', () => {
    const r = parseSnapOutput('{"label":"cup","words":["cup"],"concept":"nonsense","box":null}');
    expect(r?.concept).toBe('object');
  });

  it('clamps an out-of-range box into the photo instead of trusting it blindly', () => {
    const r = parseSnapOutput('{"label":"cup","words":["cup"],"concept":"object","box":{"x":0.9,"y":-0.2,"w":0.9,"h":2}}');
    expect(r?.circle).not.toBeNull();
    expect(r!.circle!.x).toBeGreaterThanOrEqual(0);
    expect(r!.circle!.x).toBeLessThanOrEqual(1);
    expect(r!.circle!.x + r!.circle!.w).toBeLessThanOrEqual(1.0001);
    expect(r!.circle!.y).toBeGreaterThanOrEqual(0);
    expect(r!.circle!.y + r!.circle!.h).toBeLessThanOrEqual(1.0001);
  });

  it('drops a degenerate (near-zero) box rather than keeping an unusable circle', () => {
    const r = parseSnapOutput('{"label":"cup","words":["cup"],"concept":"object","box":{"x":0.5,"y":0.5,"w":0.001,"h":0.001}}');
    expect(r?.circle).toBeNull();
  });

  it('returns null for unparseable garbage', () => {
    expect(parseSnapOutput('not json at all')).toBeNull();
  });
});

describe('buildSnapMessages', () => {
  it('attaches the photo as an image_url content part, not as text', () => {
    const messages = buildSnapMessages('ZmFrZQ==');
    const user = messages.find((m) => m.role === 'user')!;
    expect(Array.isArray(user.content)).toBe(true);
    const parts = user.content as { type: string }[];
    expect(parts.some((p) => p.type === 'image_url')).toBe(true);
  });
});
