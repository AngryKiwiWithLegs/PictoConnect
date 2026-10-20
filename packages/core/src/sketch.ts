// AI sketch recognition (the plan: "AI help comes later: it recognizes the drawing and offers a few candidate pictures (is this what you mean?),
// as candidates only; he confirms with ✓, and it never decides for him"): the shared canvas already carries
// normalized Stroke points (see SharedCanvas.tsx) for drawing on-screen; this
// module turns the same points into a self-contained SVG for the server to
// rasterize, and parses Agnes's reply into CANDIDATE words only. Nothing here
// ever picks a winner — parseSketchOutput returns a list, and the human taps
// the ✓ themselves (apps/mobile wiring), same "better fewer pictures" caution as snap.ts.

import { extractJson } from './ai';
import type { Stroke } from './protocol';

const VIEWBOX = 1000;

/** Pure: same points SharedCanvas renders, laid out in a fixed-size white-background SVG so rasterization is deterministic regardless of the phone's on-screen canvas size. */
export function buildSketchSvg(strokes: Stroke[]): string {
  const lines = strokes
    .map((s) => {
      const pts: string[] = [];
      for (let i = 0; i + 1 < s.points.length; i += 2) {
        pts.push(`${(s.points[i]! * VIEWBOX).toFixed(1)},${(s.points[i + 1]! * VIEWBOX).toFixed(1)}`);
      }
      return `<polyline points="${pts.join(' ')}" fill="none" stroke="#000000" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" />`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX} ${VIEWBOX}" width="${VIEWBOX}" height="${VIEWBOX}"><rect x="0" y="0" width="${VIEWBOX}" height="${VIEWBOX}" fill="#ffffff" />${lines}</svg>`;
}

export const SKETCH_SYSTEM_PROMPT = `You are looking at a simple hand drawing made in PictoConnect, a picture bridge for a language learner.
The drawing is rough — strokes on a plain white background, not a finished picture. Guess what it is meant to show.
Output JSON only, no explanation, with exactly this key:
  candidates: 1 to 4 English words, lowercase, singular, ordered most to least likely (e.g. ["house","tent","box"]).
If the drawing is too sparse or unclear to guess anything reasonable, return candidates as an empty array.`;

export function buildSketchMessages(base64Png: string) {
  return [
    { role: 'system' as const, content: SKETCH_SYSTEM_PROMPT },
    {
      role: 'user' as const,
      content: [
        { type: 'text' as const, text: 'What is this drawing?' },
        { type: 'image_url' as const, image_url: { url: `data:image/png;base64,${base64Png}` } },
      ],
    },
  ];
}

/** Null (not empty array) when the reply can't be parsed at all — the caller treats that as "nothing to suggest", same shape as parseSnapOutput. */
export function parseSketchOutput(raw: string): string[] | null {
  const v = extractJson(raw) as Partial<{ candidates: unknown }> | null;
  if (!v || typeof v !== 'object') return null;
  if (!Array.isArray(v.candidates)) return null;
  const words = v.candidates
    .filter((w): w is string => typeof w === 'string' && !!w.trim())
    .map((w) => w.trim().toLowerCase());
  return [...new Set(words)].slice(0, 4);
}
