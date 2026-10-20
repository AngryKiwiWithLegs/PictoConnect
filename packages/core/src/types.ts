// Data model shared by every part of PictoConnect.
// Assets are always referenced by id, so swapping an image, a style or a model
// never touches a learner's lexicon (see "共同词库、学习者模型与数据结构").

/** Normalized rectangle, 0..1 relative to the asset's width and height. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Something on a picture that can be circled ("可圈对象"). */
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

/** One picture, animation or video (素材). */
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
  /**
   * Canadian Language Benchmarks level, 1-3 only (方案 "难度...对接加拿大语言
   * 基准 CLB...先覆盖最低的1到3级，只作后台参考，不在界面上显示"). A rough,
   * heuristic estimate (see clb.ts) for future curriculum sequencing — never
   * rendered to a learner or tutor, and never used to gate anything today.
   */
  clb?: 1 | 2 | 3;
  /**
   * 三维索引的第二维 (方案 "三维索引": "任务（要办的事）：问路、求助、描述
   * 症状、问价格、表达拒绝、道歉等") — what real-world errand this picture
   * supports, alongside `scenes` (where) and `clb` (how hard). A rough,
   * scene-driven heuristic estimate (see taskTags.ts), same backend-only
   * status as `clb`.
   */
  tasks?: string[];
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

/** One learner's progress on one item (学习状态). Lives only on the learner's phone. */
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
  /** When this word is next due for a review session (see review.ts, FSRS). */
  nextReviewAt?: number;
  /** FSRS's own scheduling state; opaque here, read only by review.ts. */
  review?: import('./review').ReviewCard;
  /** Where the item first came from. */
  origin: 'session' | 'ladder';
}

/** lemma -> state. Missing lemma means "unseen". */
export type Lexicon = Record<string, ItemState>;

/** A practice card on the learner's phone (卡片). */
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
