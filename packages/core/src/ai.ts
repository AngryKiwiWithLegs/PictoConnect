// Slow layer of the bridge: an LLM refines the rule-based frame. It sees only
// the tutor's English sentence, the states of the words in that sentence and
// the candidate pictures' labels, never anything the learner made or said.
// Its answer is validated against the candidates and the rules; anything
// invalid is dropped and the rule-based frame stays on screen.

import { analyze, circleFor, tokenViews, type Frame, type PackIndex } from './match';
import type { Lexicon, MasteryState } from './types';

export interface JudgeCandidate {
  id: string;
  label: string;
  words: string[];
  objects: string[];
}

export interface JudgeRequest {
  sentence: string;
  recent_turns: string[];
  /** States of the content words in this sentence only. */
  learner_lexicon: Record<string, MasteryState>;
  candidates: JudgeCandidate[];
}

/** Output schema from the design doc. */
export interface JudgeResult {
  image_id: string | null;
  highlight_words: string[];
  dim_words: string[];
  circle_targets: string[];
  confidence: number;
  fallback: 'none' | 'no_match' | 'ask_teacher';
}

export const JUDGE_SYSTEM_PROMPT = `You are the key-word judge inside PictoConnect, a picture bridge between an English-speaking tutor and a learner.
The learner shares no language with the tutor, and no AI model understands the learner's language, so the picture you choose is the only bridge.
The tutor just said one English sentence. Decide which candidate picture to show, which word to highlight, and which object on the picture to circle.

Input: sentence, recent_turns, learner_lexicon (word -> unseen | learning | mastered; missing words are unseen), candidates.

Rules:
1. Only choose image_id from candidates. If no candidate shows what the sentence means, return image_id null with fallback "no_match". Never invent ids.
2. Highlight at most 1 unseen word, never more than 2. Prefer words a picture can show: concrete things, places, people, visible actions.
3. Never highlight function words (the, a, is, to, my, ...).
4. Put mastered words in dim_words. Learning words are hinted by the app; do not highlight them unless no unseen word fits.
5. Question words (what, where, who, when, why, how, which) are fixed symbols: never highlight them.
6. Watch for idioms and other senses: "I'm running late" is not about running. If the picture would teach a wrong meaning, return no_match.
7. When unsure, choose the simpler picture and highlight fewer words. Showing less is better than showing something wrong. Use fallback "ask_teacher" when the sentence is too long or too abstract and the tutor should say it more simply.
8. circle_targets must be object names from the chosen candidate's objects.
9. Output JSON only, no explanation, with exactly these keys: image_id, highlight_words, dim_words, circle_targets, confidence (0 to 1), fallback.`;

interface Example {
  input: JudgeRequest;
  output: JudgeResult;
}

const EXAMPLES: Example[] = [
  {
    input: {
      sentence: 'This is my cup.',
      recent_turns: [],
      learner_lexicon: { cup: 'unseen' },
      candidates: [
        { id: 'cup-with-straw', label: 'cup', words: ['cup', 'drink'], objects: ['cup'] },
        { id: 'hot-beverage', label: 'coffee', words: ['coffee', 'tea', 'cup'], objects: ['cup'] },
      ],
    },
    output: { image_id: 'cup-with-straw', highlight_words: ['cup'], dim_words: [], circle_targets: ['cup'], confidence: 0.9, fallback: 'none' },
  },
  {
    input: {
      sentence: 'Do you want water or milk?',
      recent_turns: ['Are you thirsty?'],
      learner_lexicon: { water: 'mastered', milk: 'unseen' },
      candidates: [
        { id: 'potable-water', label: 'water', words: ['water'], objects: ['water'] },
        { id: 'glass-of-milk', label: 'milk', words: ['milk'], objects: ['milk'] },
      ],
    },
    output: { image_id: 'glass-of-milk', highlight_words: ['milk'], dim_words: ['water'], circle_targets: ['milk'], confidence: 0.8, fallback: 'none' },
  },
  {
    input: {
      sentence: "Sorry, I'm running late today.",
      recent_turns: [],
      learner_lexicon: {},
      candidates: [{ id: 'person-running', label: 'run', words: ['run'], objects: ['person'] }],
    },
    output: { image_id: null, highlight_words: [], dim_words: [], circle_targets: [], confidence: 0.7, fallback: 'no_match' },
  },
];

/** A content part for a multi-modal message (OpenAI-compatible image input). */
export type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  /** A plain string for text-only turns; an array of parts to attach a photo (the plan's "tutor's live photo"). */
  content: string | ContentPart[];
}

export function buildJudgeMessages(req: JudgeRequest): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: 'system', content: JUDGE_SYSTEM_PROMPT }];
  for (const ex of EXAMPLES) {
    messages.push({ role: 'user', content: JSON.stringify(ex.input) });
    messages.push({ role: 'assistant', content: JSON.stringify(ex.output) });
  }
  messages.push({ role: 'user', content: JSON.stringify(req) });
  return messages;
}

/** Builds the request from a rule-based frame. Sends only what the doc allows. */
export function judgeRequestFor(frame: Frame, recentTurns: string[], lexicon: Lexicon, index: PackIndex): JudgeRequest {
  const { units } = analyze(frame.sentence, index, lexicon);
  const learner_lexicon: Record<string, MasteryState> = {};
  for (const u of units) if (u.kind === 'content') learner_lexicon[u.lemma] = u.state;
  const candidates: JudgeCandidate[] = [];
  for (const id of frame.candidates) {
    const a = index.byId.get(id);
    if (a) candidates.push({ id: a.id, label: a.label, words: a.words, objects: a.targets.map((t) => t.label) });
  }
  return { sentence: frame.sentence, recent_turns: recentTurns.slice(-3), learner_lexicon, candidates };
}

/** Pulls the first JSON object out of a model reply (code fences, <think> blocks, chatter). */
export function extractJson(raw: string): unknown {
  const text = raw.replace(/<think>[\s\S]*?<\/think>/g, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** Validates a model reply. Returns null if it breaks a hard rule. */
export function parseJudgeOutput(raw: string, req: JudgeRequest, index: PackIndex): JudgeResult | null {
  const v = extractJson(raw) as Partial<Record<keyof JudgeResult, unknown>> | null;
  if (!v || typeof v !== 'object') return null;

  const ids = new Set(req.candidates.map((c) => c.id));
  const image_id = v.image_id === null || v.image_id === undefined || v.image_id === '' ? null : String(v.image_id);
  if (image_id !== null && !ids.has(image_id)) return null;

  const fallback = v.fallback === 'no_match' || v.fallback === 'ask_teacher' ? v.fallback : 'none';

  // Map every surface form in the sentence ("dogs", "Dogs") to its content lemma ("dog").
  const { tokens, units } = analyze(req.sentence, index, {});
  const lemmaBySurface = new Map<string, string>();
  for (const u of units) {
    if (u.kind !== 'content') continue;
    lemmaBySurface.set(u.lemma, u.lemma);
    for (const i of u.tokens) {
      lemmaBySurface.set(tokens[i]!.lower, u.lemma);
      lemmaBySurface.set(tokens[i]!.base, u.lemma);
    }
  }
  const highlight = strings(v.highlight_words)
    .map((w) => lemmaBySurface.get(w.toLowerCase()))
    .filter((w): w is string => !!w);
  const highlight_words = [...new Set(highlight)].slice(0, 2);

  const chosen = image_id ? req.candidates.find((c) => c.id === image_id) : undefined;
  const circle_targets = strings(v.circle_targets).filter((t) => chosen?.objects.includes(t));

  const c = typeof v.confidence === 'number' ? v.confidence : Number(v.confidence);
  return {
    image_id,
    highlight_words,
    dim_words: strings(v.dim_words),
    circle_targets,
    confidence: Number.isFinite(c) ? Math.min(1, Math.max(0, c)) : 0.5,
    fallback: image_id === null ? (fallback === 'none' ? 'no_match' : fallback) : fallback,
  };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : [];
}

/** Merges a validated AI result into the rule-based frame. */
export function applyJudge(frame: Frame, result: JudgeResult, lexicon: Lexicon, index: PackIndex): Frame {
  const { tokens, units } = analyze(frame.sentence, index, lexicon);
  // Rule 2: only unseen words may be highlighted, unless nothing else fits.
  const unseen = result.highlight_words.filter((w) => (lexicon[w]?.state ?? 'unseen') === 'unseen');
  const highlight = (unseen.length ? unseen : result.highlight_words).slice(0, 2);
  const asset = result.image_id ? index.byId.get(result.image_id) ?? null : null;
  const circle = asset
    ? (asset.targets.find((t) => result.circle_targets.includes(t.label)) ?? circleFor(asset, highlight))
    : null;
  return {
    ...frame,
    tokens: tokenViews(tokens.map((t) => t.text), units, highlight),
    assetId: asset?.id ?? null,
    candidates: asset && !frame.candidates.includes(asset.id) ? [asset.id, ...frame.candidates] : frame.candidates,
    circle,
    highlight,
    confidence: result.confidence,
    fallback: asset ? 'none' : result.fallback === 'none' ? 'no_match' : result.fallback,
    source: 'ai',
  };
}

/** Whether the AI frame differs enough from the rule frame to be worth sending. */
export function framesDiffer(a: Frame, b: Frame): boolean {
  return a.assetId !== b.assetId || a.fallback !== b.fallback || a.highlight.join('|') !== b.highlight.join('|') || a.circle?.label !== b.circle?.label;
}

