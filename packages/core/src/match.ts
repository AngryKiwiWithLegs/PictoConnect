// Fast layer of the bridge: sentence + learner lexicon + content pack -> a frame
// (picture, circle, highlighted words) in well under a millisecond, with no
// network. The AI judge (ai.ts) may refine the frame a moment later.

import { isFunctionWord, isQuestion, isQuestionWord, lemmatize, tokenize } from './text';
import type { Asset, CircleTarget, Concept, ContentPack, Lexicon, MasteryState } from './types';

export interface PackIndex {
  byWord: Map<string, Asset[]>;
  byId: Map<string, Asset>;
}

export function buildIndex(packs: ContentPack[]): PackIndex {
  const byWord = new Map<string, Asset[]>();
  const byId = new Map<string, Asset>();
  for (const pack of packs) {
    for (const asset of pack.assets) {
      if (asset.review === 'rejected') continue;
      byId.set(asset.id, asset);
      for (const word of asset.words) {
        const key = word.toLowerCase();
        const list = byWord.get(key) ?? [];
        list.push(asset);
        byWord.set(key, list);
      }
    }
  }
  return { byWord, byId };
}

export type TokenRole = 'highlight' | 'hint' | 'dim' | 'question' | 'punct';

export interface TokenView {
  text: string;
  lemma: string | null;
  role: TokenRole;
}

export type Fallback = 'none' | 'no_match' | 'ask_teacher';

/** What both phones show for one tutor sentence. */
export interface Frame {
  utteranceId: string;
  sentence: string;
  tokens: TokenView[];
  assetId: string | null;
  /** Other pictures for "Swap picture", best first. Includes assetId. */
  candidates: string[];
  circle: CircleTarget | null;
  /** Highlighted lemmas, at most 2. */
  highlight: string[];
  isQuestion: boolean;
  confidence: number;
  fallback: Fallback;
  source: 'rules' | 'ai' | 'tutor';
}

type UnitKind = 'content' | 'function' | 'question' | 'punct';

/** A word, a two-word phrase from the pack (e.g. "bus stop"), or punctuation. */
export interface Unit {
  tokens: number[];
  lemma: string;
  kind: UnitKind;
  imageable: boolean;
  state: MasteryState;
  concept: Concept | null;
}

const CONCEPT_RANK: Record<Concept, number> = {
  object: 3, place: 3, person: 3, body: 3, action: 2, feeling: 1, other: 1,
};

export function analyze(sentence: string, index: PackIndex, lexicon: Lexicon) {
  const tokens = tokenize(sentence);
  const known = (w: string) => index.byWord.has(w) || w in lexicon;
  const lemmas = tokens.map((t) => (t.isWord ? lemmatize(t.base, known) : t.text));
  const units: Unit[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if (!tok.isWord) {
      units.push({ tokens: [i], lemma: tok.text, kind: 'punct', imageable: false, state: 'unseen', concept: null });
      continue;
    }
    const next = tokens[i + 1];
    if (next?.isWord) {
      const phrase = [`${lemmas[i]} ${lemmas[i + 1]}`, `${tok.lower} ${next.lower}`].find((p) => index.byWord.has(p));
      if (phrase) {
        units.push(contentUnit([i, i + 1], phrase, index, lexicon));
        i++;
        continue;
      }
    }
    const lemma = lemmas[i]!;
    if (isQuestionWord(tok.base)) {
      units.push({ tokens: [i], lemma: tok.base, kind: 'question', imageable: false, state: 'unseen', concept: null });
    } else if (isFunctionWord(tok.base) || isFunctionWord(lemma)) {
      units.push({ tokens: [i], lemma, kind: 'function', imageable: false, state: 'unseen', concept: null });
    } else {
      units.push(contentUnit([i], lemma, index, lexicon));
    }
  }
  return { tokens, units };
}

function contentUnit(tokens: number[], lemma: string, index: PackIndex, lexicon: Lexicon): Unit {
  const assets = index.byWord.get(lemma);
  return {
    tokens,
    lemma,
    kind: 'content',
    imageable: !!assets?.length,
    state: lexicon[lemma]?.state ?? 'unseen',
    concept: assets?.[0] ? (assets[0].actions?.includes(lemma) ? 'action' : assets[0].concept) : null,
  };
}

const rank = (u: Unit) => (u.concept ? CONCEPT_RANK[u.concept] : 0);

/** Concrete things first, then sentence order (sort is stable). */
function byPreference(units: Unit[]): Unit[] {
  return [...units].sort((a, b) => rank(b) - rank(a));
}

export function bestAsset(lemma: string, index: PackIndex): Asset | null {
  const assets = index.byWord.get(lemma);
  if (!assets?.length) return null;
  return assets.find((a) => a.label === lemma) ?? assets[0]!;
}

export function circleFor(asset: Asset, lemmas: string[]): CircleTarget | null {
  return asset.targets.find((t) => lemmas.includes(t.label)) ?? asset.targets[0] ?? null;
}

export interface JudgeInput {
  utteranceId: string;
  sentence: string;
  lexicon: Lexicon;
  index: PackIndex;
  /** Rule 2: normally 1, never more than 2. */
  maxHighlights?: 1 | 2;
}

/** Rule-based key-word judgment and picture choice (rules 1-7, without AI). */
export function judgeByRules(input: JudgeInput): Frame {
  const { sentence, lexicon, index } = input;
  const max = input.maxHighlights ?? 1;
  const { tokens, units } = analyze(sentence, index, lexicon);
  const content = units.filter((u) => u.kind === 'content');
  const picturable = byPreference(content.filter((u) => u.imageable));

  const highlightUnits = picturable.filter((u) => u.state === 'unseen').slice(0, max);
  const focus =
    highlightUnits[0] ??
    picturable.find((u) => u.state === 'learning') ??
    picturable[0] ??
    null;

  const asset = focus ? bestAsset(focus.lemma, index) : null;
  const highlight = highlightUnits.map((u) => u.lemma);

  const candidates: string[] = [];
  for (const u of focus ? [focus, ...picturable.filter((p) => p !== focus)] : []) {
    for (const a of index.byWord.get(u.lemma) ?? []) {
      if (!candidates.includes(a.id)) candidates.push(a.id);
    }
  }

  return {
    utteranceId: input.utteranceId,
    sentence,
    tokens: tokenViews(tokens.map((t) => t.text), units, highlight),
    assetId: asset?.id ?? null,
    candidates: candidates.slice(0, 8),
    circle: asset && focus ? circleFor(asset, [focus.lemma]) : null,
    highlight,
    isQuestion: isQuestion(sentence, tokens),
    confidence: !asset ? 0 : highlight.length && asset.label === focus?.lemma ? 0.7 : 0.5,
    fallback: asset ? 'none' : 'no_match',
    source: 'rules',
  };
}

export function tokenViews(texts: string[], units: Unit[], highlight: string[]): TokenView[] {
  const views: TokenView[] = texts.map((text) => ({ text, lemma: null, role: 'dim' }));
  for (const u of units) {
    const role: TokenView['role'] =
      u.kind === 'punct'
        ? 'punct'
        : u.kind === 'question'
          ? 'question'
          : u.kind === 'content' && highlight.includes(u.lemma)
            ? 'highlight'
            : u.kind === 'content' && u.state === 'learning'
              ? 'hint'
              : 'dim';
    for (const i of u.tokens) views[i] = { text: texts[i]!, lemma: u.kind === 'punct' ? null : u.lemma, role };
  }
  return views;
}

/**
 * "Swap picture": show another candidate (or any picture the tutor picked). The
 * highlight follows the picture, so word and picture never disagree: if the
 * new picture shows another word of the sentence, that word is highlighted.
 */
export function withAsset(frame: Frame, assetId: string, index: PackIndex, lexicon: Lexicon): Frame {
  const asset = index.byId.get(assetId);
  if (!asset) return frame;
  const { tokens, units } = analyze(frame.sentence, index, lexicon);
  const shown = units.filter((u) => u.kind === 'content' && asset.words.includes(u.lemma)).map((u) => u.lemma);
  const keep = frame.highlight.filter((l) => shown.includes(l));
  const highlight = keep.length ? keep : shown.slice(0, 1);
  return {
    ...frame,
    tokens: tokenViews(tokens.map((t) => t.text), units, highlight),
    assetId,
    circle: circleFor(asset, highlight.length ? highlight : asset.words),
    highlight,
    candidates: frame.candidates.includes(assetId) ? frame.candidates : [assetId, ...frame.candidates],
    fallback: 'none',
    source: 'tutor',
  };
}

/** The candidate after the current one, wrapping around; null if there is none. */
export function nextCandidate(frame: Frame): string | null {
  const { candidates, assetId } = frame;
  if (!candidates.length) return null;
  const at = assetId ? candidates.indexOf(assetId) : -1;
  const next = candidates[(at + 1) % candidates.length]!;
  return next === assetId ? null : next;
}

/**
 * Content words the learner has not met yet. Function and question words are
 * not counted, so "This is a ___" counts only the blank (bridging).
 */
export function newWords(sentence: string, index: PackIndex, lexicon: Lexicon): string[] {
  const { units } = analyze(sentence, index, lexicon);
  return [...new Set(units.filter((u) => u.kind === 'content' && u.state === 'unseen').map((u) => u.lemma))];
}
