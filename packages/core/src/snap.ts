// Tutor's live photo (the plan's "tutor's live photo" / M3 roadmap): the tutor photographs something
// real in the room and the AI labels it on the spot. Unlike judgeByRules/
// applyJudge, there is no fixed candidate list to validate against — the
// photo itself is the picture — so validation here is about clamping the
// AI's answer into a shape the rest of the app already trusts (a real
// Concept, a box inside the photo), never about trusting its judgement on
// *content*. The photo is session- and phone-local only (the plan's "tutor's live photo":
// never added to the public picture library), so this never touches the content pack or its review flow.

import { extractJson } from './ai';
import type { Box, Concept } from './types';

const CONCEPTS: Concept[] = ['object', 'place', 'person', 'body', 'action', 'feeling', 'other'];

export interface SnapResult {
  label: string;
  words: string[];
  concept: Concept;
  /** Null when the model can't point at one thing in particular. */
  circle: Box | null;
}

export const SNAP_SYSTEM_PROMPT = `You are labeling a photo a tutor just took in PictoConnect, a picture bridge for a learner who shares no language with the tutor.
Look at the photo and name the single most useful thing in it for a language lesson — a concrete object, place, person, body part, action or feeling.
Output JSON only, no explanation, with exactly these keys:
  label: the canonical English word, lowercase, singular (e.g. "cup", not "cups" or "a cup").
  words: 1-3 English words or short phrases this photo could teach (include label).
  concept: one of object, place, person, body, action, feeling, other.
  box: {x,y,w,h} normalized 0 to 1, a rectangle around that thing in the photo — x,y is the top-left corner. Null if nothing in particular stands out.
If the photo is too blurry, dark, or ambiguous to label with any confidence, return label as an empty string.`;

export function buildSnapMessages(base64Jpeg: string) {
  return [
    { role: 'system' as const, content: SNAP_SYSTEM_PROMPT },
    {
      role: 'user' as const,
      content: [
        { type: 'text' as const, text: 'Label this photo.' },
        { type: 'image_url' as const, image_url: { url: `data:image/jpeg;base64,${base64Jpeg}` } },
      ],
    },
  ];
}

function clamp01(n: unknown): number {
  const v = typeof n === 'number' ? n : Number(n);
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

/** Null when the model didn't commit to a usable label — the photo is simply discarded, same "better fewer pictures" rule as everywhere else. */
export function parseSnapOutput(raw: string): SnapResult | null {
  const v = extractJson(raw) as Partial<{ label: unknown; words: unknown; concept: unknown; box: unknown }> | null;
  if (!v || typeof v !== 'object') return null;
  const label = typeof v.label === 'string' ? v.label.trim().toLowerCase() : '';
  if (!label) return null;

  const words = Array.isArray(v.words) ? v.words.filter((w): w is string => typeof w === 'string' && !!w.trim()).map((w) => w.toLowerCase()) : [];
  if (!words.includes(label)) words.unshift(label);

  const concept = CONCEPTS.includes(v.concept as Concept) ? (v.concept as Concept) : 'object';

  let circle: Box | null = null;
  if (v.box && typeof v.box === 'object') {
    const b = v.box as Record<string, unknown>;
    const x = clamp01(b.x);
    const y = clamp01(b.y);
    const w = Math.min(1 - x, clamp01(b.w) || 1 - x);
    const h = Math.min(1 - y, clamp01(b.h) || 1 - y);
    if (w > 0.02 && h > 0.02) circle = { x, y, w, h };
  }

  return { label, words: [...new Set(words)].slice(0, 3), concept, circle };
}
