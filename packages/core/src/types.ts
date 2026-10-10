// Data model shared by every part of Briladder.
// Assets are always referenced by id, so swapping an image, a style or a model
// never touches a learner's lexicon (see "Shared word bank, learner model and data structures").

/** Normalized rectangle, 0..1 relative to the asset's width and height. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Something on a picture that can be circled ("circlable object"). */
export interface CircleTarget {
  label: string;
  box: Box;
}

/** How concrete a concept is; concrete things are preferred for highlighting. */
export type Concept = 'object' | 'place' | 'person' | 'body' | 'action' | 'feeling' | 'other';

export interface AssetSource {
  origin: string;
  license: string;
  author?: string;
}

/** One picture, animation or video (asset). */
export interface Asset {
  id: string;
  kind: 'image' | 'animation' | 'video';
  /** Canonical English label, e.g. "cup". */
  label: string;
  /** Lemmas (or two-word phrases) this asset can stand for; the retrieval index. */
  words: string[];
  concept: Concept;
  /** Words shown by this picture that are actions, e.g. "look" on an eye picture. */
  actions?: string[];
  scenes: string[];
  targets: CircleTarget[];
  source: AssetSource;
  styleVersion: string;
  review: 'pending' | 'approved' | 'rejected';
  /** Inline SVG markup (dev packs). */
  svg?: string;
  /** Bundled or remote file (real packs). */
  uri?: string;
}

export interface ContentPack {
  id: string;
  version: string;
  name: string;
  /** Free-text note shown to contributors, e.g. "development placeholders". */
  note?: string;
  assets: Asset[];
}

export type MasteryState = 'unseen' | 'learning' | 'mastered';

/** One learner's progress on one item (item state). Lives only on the learner's phone. */
export interface ItemState {
  lemma: string;
  state: MasteryState;
  /** Times the item was shown and answered in any way. */
  seen: number;
  /** Correct answers in self-study. */
  correct: number;
  /** Consecutive correct answers on questions with at least 3 options. */
  streak: number;
  /** Distinct contexts (picture/exercise type) inside the current streak. */
  streakContexts: string[];
  /** When the current streak started. */
  streakStartedAt?: number;
  lastSeenAt?: number;
  nextReviewAt?: number;
  /** Where the item first came from. */
  origin: 'session' | 'ladder';
}

/** lemma -> state. Missing lemma means "unseen". */
export type Lexicon = Record<string, ItemState>;

/** A practice card on the learner's phone (card). */
export interface Card {
  id: string;
  sessionId: string;
  assetId: string;
  sentence: string;
  highlight: string[];
  circle: CircleTarget | null;
  sketchId?: string;
  /** Reserved: learner's own native-language recording. No UI in v1, never uploaded. */
  nativeAudioUri?: string;
  createdAt: number;
}
