import {
  applyJudge,
  framesDiffer,
  judgeRequestFor,
  parseJudgeOutput,
  type Frame,
  type Lexicon,
} from '@pictoconnect/core';
import { hasCloudConsent } from '../consent';
import { serverUrl } from '../config';
import { index } from '../content';

/** Whether the relay has an AI key configured AND cloud consent has been granted. */
export async function aiAvailable(): Promise<boolean> {
  if (!(await hasCloudConsent())) return false;
  try {
    const res = await fetchWithTimeout(`${serverUrl()}/health`, {}, 3000);
    return !!((await res.json()) as { ai?: boolean }).ai;
  } catch {
    return false;
  }
}

/**
 * Asks the AI layer to refine a rule-based frame. Returns the improved frame,
 * or null when the AI is unavailable, slow, invalid or agrees with the rules.
 * The phone validates the reply itself; the relay only forwards it.
 */
export async function refineFrame(room: string, frame: Frame, recentTurns: string[], lexicon: Lexicon): Promise<Frame | null> {
  if (!(await hasCloudConsent())) return null;
  const request = judgeRequestFor(frame, recentTurns, lexicon, index);
  if (!request.candidates.length) return null;
  try {
    const res = await fetchWithTimeout(
      `${serverUrl()}/api/judge`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room, request }) },
      6000,
    );
    if (!res.ok) return null;
    const { raw } = (await res.json()) as { raw?: string };
    const parsed = raw ? parseJudgeOutput(raw, request, index) : null;
    if (!parsed) return null;
    const merged = applyJudge(frame, parsed, lexicon, index);
    return framesDiffer(frame, merged) ? merged : null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
