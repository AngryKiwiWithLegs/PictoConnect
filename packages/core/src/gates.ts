// 两个关口 (roadmap.md "两个关口（写成可观察的条件，数字是初始假设）"): turns
// the document's own thresholds into something that actually gets evaluated,
// instead of leaving "did it work" as a feeling. The numbers are the
// document's own first-draft assumptions (方案 "成功指标（草案）"), not
// invented here — this module only does the arithmetic honestly. A gate with
// no real session/eval history yet reports unmet, never a default pass: the
// document is explicit that "最大的风险...只能靠真实试用来验证" (the biggest
// risk can only be answered by real use), and this must not paper over that
// by assuming "no data" means "fine so far".

export interface EvalSummary {
  /** Sentences that should get a picture and did, 0..1 (方案 "覆盖率"). */
  coverage: number;
  /** Sentences shown a picture that was actually wrong, 0..1 ("最差的错"). */
  wrongPictureRate: number;
  /** Median AI-judge latency across the eval run; null when it ran rules-only (no AI calls to time). */
  aiLatencyP50Ms: number | null;
}

export interface GateCheck {
  label: string;
  met: boolean;
  detail: string;
}

export interface GateStatus {
  met: boolean;
  checks: GateCheck[];
}

const GATE1_COVERAGE_MIN = 0.8;
const GATE1_WRONG_PICTURE_MAX = 0.05;
const GATE1_P50_LATENCY_MAX_MS = 2000;

/**
 * 关口 1，桥可用 (roadmap.md): run against an eval/run.ts summary, plus
 * whether a real learner's "没懂" count has actually been trending down
 * across real sessions (packages/core/metrics.ts's lostTrendIsImproving) —
 * that part can't come from the eval script, since it needs real sessions.
 */
export function evaluateGate1(evalSummary: EvalSummary, lostTrendImproving: boolean | null): GateStatus {
  const checks: GateCheck[] = [
    {
      label: 'real-sentence coverage ≥ 80%',
      met: evalSummary.coverage >= GATE1_COVERAGE_MIN,
      detail: `${Math.round(evalSummary.coverage * 100)}%`,
    },
    {
      label: 'wrong-picture rate ≤ 5%',
      met: evalSummary.wrongPictureRate <= GATE1_WRONG_PICTURE_MAX,
      detail: `${Math.round(evalSummary.wrongPictureRate * 100)}%`,
    },
    {
      label: 'AI layer p50 latency ≤ 2s',
      met: evalSummary.aiLatencyP50Ms === null ? false : evalSummary.aiLatencyP50Ms <= GATE1_P50_LATENCY_MAX_MS,
      detail: evalSummary.aiLatencyP50Ms === null ? 'no AI run yet — re-run eval with --ai' : `${evalSummary.aiLatencyP50Ms}ms`,
    },
    {
      label: 'a real learner\'s "没懂" count is trending down across sessions',
      met: lostTrendImproving === true,
      detail: lostTrendImproving === null ? 'no real-session history yet (needs ≥3 sessions)' : lostTrendImproving ? 'improving' : 'not improving yet',
    },
  ];
  return { met: checks.every((c) => c.met), checks };
}

const GATE2_DAYS_PER_WEEK_MIN = 3;
const GATE2_RETENTION_MIN = 0.6;

/** 关口 2，梯可用 (roadmap.md): from a real learner's own on-phone history (packages/core/metrics.ts). */
export function evaluateGate2(practiceDaysThisWeek: number, weekRetentionRate: number | null): GateStatus {
  const checks: GateCheck[] = [
    {
      label: 'opened practice on ≥ 3 days this week without being reminded',
      met: practiceDaysThisWeek >= GATE2_DAYS_PER_WEEK_MIN,
      detail: `${practiceDaysThisWeek} day(s)`,
    },
    {
      label: 'week-later retention on ≥3-option questions ≥ 60%',
      met: weekRetentionRate !== null && weekRetentionRate >= GATE2_RETENTION_MIN,
      detail: weekRetentionRate === null ? 'no week-old mastered words yet' : `${Math.round(weekRetentionRate * 100)}%`,
    },
  ];
  return { met: checks.every((c) => c.met), checks };
}
