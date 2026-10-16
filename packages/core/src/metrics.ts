// 成功指标 (方案 "成功指标（草案）" + "两个关口"): the doc names four
// numbers outright and says "需要能量出来" — these compute exactly those
// from whatever history exists. Only real use over real time can answer
// "is the gate open"; these functions just make that answerable from data
// instead of a feeling, which is the one part of 两个关口 that code can do —
// the trial itself still has to be real.
//
// 关口1 的另外三项（覆盖率、配错图率、AI 延迟）already come out of
// `npm run eval -- --ai` — not duplicated here.

import type { ItemState } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** One learner-phone-local record of a finished classroom session. */
export interface SessionSummary {
  at: number;
  utterances: number;
  /** Learner-pressed "没懂", this session. */
  lostCount: number;
  /** Tutor's "换一张", this session. */
  swaps: number;
}

/** 每堂课按"没懂"的次数，按时间顺序——关口1 要看它是不是在下降。 */
export function lostPerSession(history: SessionSummary[]): number[] {
  return [...history].sort((a, b) => a.at - b.at).map((s) => s.lostCount);
}

/** True once there are enough sessions to say anything, and the trend across them is non-increasing. */
export function lostTrendIsImproving(history: SessionSummary[]): boolean | null {
  const series = lostPerSession(history);
  if (series.length < 3) return null; // not enough sessions yet to call it a trend
  const half = Math.floor(series.length / 2);
  const earlyAvg = average(series.slice(0, half));
  const lateAvg = average(series.slice(-half));
  return lateAvg <= earlyAvg;
}

/** 换图率 for one session: "换一张" count / sentences said that session. */
export function swapRate(summary: SessionSummary): number {
  return summary.utterances > 0 ? summary.swaps / summary.utterances : 0;
}

/**
 * 一周后仍然记得的词的比例 (关口2): among words that reached "mastered" at
 * least 7 days ago, the share still "mastered" now (not knocked back to
 * "learning" by a missed review). Null when there isn't a week of history
 * yet — reporting 0% then would just be wrong, not pessimistic.
 */
export function weekRetentionRate(lexicon: Record<string, ItemState>, now: number): number | null {
  const eligible = Object.values(lexicon).filter(
    (it) => it.lastSeenAt !== undefined && now - it.lastSeenAt >= 7 * DAY_MS && (it.state === 'mastered' || it.state === 'learning'),
  );
  if (!eligible.length) return null;
  const stillMastered = eligible.filter((it) => it.state === 'mastered').length;
  return stillMastered / eligible.length;
}

/** 自学完成率 (关口2 "没人提醒时每周至少3天打开"): distinct days with a practice open, in the last 7 days. */
export function practiceDaysThisWeek(openTimestamps: number[], now: number): number {
  const days = new Set(openTimestamps.filter((t) => now - t < 7 * DAY_MS).map((t) => Math.floor(t / DAY_MS)));
  return days.size;
}

function average(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

/**
 * p-th percentile of real millisecond samples (方案 "课堂主流程": "从老师说
 * 完到出图的延迟要实测" — eval/run.ts only times the synthetic AI call;
 * this is for the real end-to-end delay recorded during actual mic use, see
 * apps/mobile's recordSttLatency). Null with no samples yet — never 0, which
 * would misleadingly read as "instant".
 */
export function latencyPercentile(samplesMs: number[], p: number): number | null {
  if (!samplesMs.length) return null;
  const sorted = [...samplesMs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
}
