// AI whole-sentence scene picture (user feedback "I want the picture to show the entire sentence"):
// unlike the content-pack icons (one concept = one static picture),
// Agnes's dedicated image model can draw a custom scene for the WHOLE
// sentence — "a person eating an apple" instead of just an apple. This is
// strictly opt-in per sentence (a button press, not automatic): it costs
// real time (~10s) and a real API call per the plan's own privacy rule
// (send only the sentence text, same as the judge layer already does), and
// a generated scene is treated exactly like the tutor's live photo — session-local,
// never entering the public content pack, never auto-replacing the fast
// layer's picture without a human choosing it.
//
// two-step generation, not one: feeding an idiom like "I'm running late" straight to
// the image model draws it literally (confirmed live — it drew someone
// sitting, not even running). The SAME provider's chat model already
// understands English idioms correctly (also confirmed live, used for the
// AI judge layer) — so the sentence goes through that first, rewritten into
// one concrete, literal visual description, and THAT is what gets drawn.

import type { ChatMessage } from './ai';

export const DESCRIBE_SCENE_SYSTEM_PROMPT = `You turn one English sentence into ONE short, concrete, literal description of a scene a flat-illustration artist could draw.
Rules:
- Resolve idioms and figures of speech into what they actually mean ("running late" means hurrying/checking the time because of being delayed — never draw literal running unless the sentence is actually about running).
- Describe a clear physical pose and action — walking, reaching, pointing, sitting only if the sentence is actually about sitting/resting. Never default to a static or seated pose when the sentence describes something more active.
- Name concrete objects the sentence mentions.
- One sentence, present tense, no quotes, no explanation, nothing else.`;

export function buildDescribeSceneMessages(sentence: string): ChatMessage[] {
  return [
    { role: 'system', content: DESCRIBE_SCENE_SYSTEM_PROMPT },
    { role: 'user', content: sentence.trim() },
  ];
}

/**
 * Style guide (the plan: "content library... also set up a style guide (palette, lines, lighting, character features)
 * that every newly generated picture follows afterwards"): one fixed style suffix applied to every
 * generation, so scenes stay visually consistent with each other instead of
 * each looking like a different source. Explicitly pushes back on the image
 * model's observed default toward a static seated pose regardless of prompt.
 */
export const SCENE_STYLE_SUFFIX =
  'dynamic pose that matches the described action, not generically sitting or idle unless the scene is actually about resting. simple flat vector illustration in the style of modern app onboarding graphics, plain white background, soft pastel color accents, clean thin black line art, no text, no watermark, dignified and not childish';

export function buildScenePrompt(description: string): string {
  return `${description.trim()}. ${SCENE_STYLE_SUFFIX}`;
}

/** The shape every OpenAI-compatible /images/generations reply takes. Null when the provider returned nothing usable. */
export function parseSceneGenOutput(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data) || !data.length) return null;
  const first = data[0] as { url?: unknown; b64_json?: unknown };
  if (typeof first.url === 'string' && first.url.startsWith('https://')) return first.url;
  if (typeof first.b64_json === 'string' && first.b64_json.length > 100) return `data:image/png;base64,${first.b64_json}`;
  return null;
}
