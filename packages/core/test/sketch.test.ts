import { describe, expect, it } from 'vitest';
import { buildSketchMessages, buildSketchSvg, parseSketchOutput } from '../src/sketch';
import type { Stroke } from '../src/protocol';

describe('buildSketchSvg', () => {
  it('renders every stroke as a polyline, scaled into a fixed viewBox', () => {
    const strokes: Stroke[] = [{ strokeId: 'a', from: 'tutor', points: [0, 0, 0.5, 0.5, 1, 1] }];
    const svg = buildSketchSvg(strokes);
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox="0 0 1000 1000"');
    expect(svg).toContain('<polyline');
    expect(svg).toContain('500.0,500.0');
  });

  it('produces a plain white background with no strokes', () => {
    const svg = buildSketchSvg([]);
    expect(svg).toContain('fill="#ffffff"');
    expect(svg).not.toContain('<polyline');
  });
});

describe('parseSketchOutput', () => {
  it('parses a well-formed candidate list', () => {
    expect(parseSketchOutput('{"candidates":["house","tent","box"]}')).toEqual(['house', 'tent', 'box']);
  });

  it('an empty candidate list means nothing confident to suggest', () => {
    expect(parseSketchOutput('{"candidates":[]}')).toEqual([]);
  });

  it('dedupes and caps at 4 candidates', () => {
    const r = parseSketchOutput('{"candidates":["cup","cup","Cup","a","b","c"]}');
    expect(r).toEqual(['cup', 'a', 'b', 'c']);
  });

  it('returns null for unparseable garbage, not an empty list', () => {
    expect(parseSketchOutput('not json at all')).toBeNull();
  });

  it('returns null when candidates is missing or the wrong shape', () => {
    expect(parseSketchOutput('{"candidates":"house"}')).toBeNull();
    expect(parseSketchOutput('{}')).toBeNull();
  });
});

describe('buildSketchMessages', () => {
  it('attaches the rasterized drawing as an image_url content part, not as text', () => {
    const messages = buildSketchMessages('ZmFrZQ==');
    const user = messages.find((m) => m.role === 'user')!;
    expect(Array.isArray(user.content)).toBe(true);
    const parts = user.content as { type: string }[];
    expect(parts.some((p) => p.type === 'image_url')).toBe(true);
  });
});
