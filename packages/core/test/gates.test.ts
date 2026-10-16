import { describe, expect, it } from 'vitest';
import { evaluateGate1, evaluateGate2 } from '../src/gates';

describe('evaluateGate1 (Bridge usable)', () => {
  const passing = { coverage: 0.85, wrongPictureRate: 0.02, aiLatencyP50Ms: 1200 };

  it('is met only when every threshold passes, including real-session lost-trend data', () => {
    expect(evaluateGate1(passing, true).met).toBe(true);
  });

  it('fails on low coverage even if everything else passes', () => {
    const status = evaluateGate1({ ...passing, coverage: 0.5 }, true);
    expect(status.met).toBe(false);
    expect(status.checks.find((c) => c.label.includes('coverage'))?.met).toBe(false);
  });

  it('fails on a wrong-picture rate above 5%', () => {
    expect(evaluateGate1({ ...passing, wrongPictureRate: 0.2 }, true).met).toBe(false);
  });

  it('fails when there has been no AI run yet (latency unknown), not vacuously passes', () => {
    const status = evaluateGate1({ ...passing, aiLatencyP50Ms: null }, true);
    expect(status.met).toBe(false);
  });

  it('never passes on "not enough data yet" for the real-session lost trend — null is not a pass', () => {
    expect(evaluateGate1(passing, null).met).toBe(false);
    expect(evaluateGate1(passing, false).met).toBe(false);
  });
});

describe('evaluateGate2 (Ladder usable)', () => {
  it('is met only when both the usage and retention thresholds pass', () => {
    expect(evaluateGate2(4, 0.75).met).toBe(true);
  });

  it('fails when practiced fewer than 3 days this week', () => {
    expect(evaluateGate2(2, 0.9).met).toBe(false);
  });

  it('fails when retention is below 60%', () => {
    expect(evaluateGate2(5, 0.4).met).toBe(false);
  });

  it('never passes on "no retention history yet" — null is not a pass', () => {
    expect(evaluateGate2(5, null).met).toBe(false);
  });
});
