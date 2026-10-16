// Style-transfer layer (M3 roadmap, the plan's "optional") + batch pre-generation of verb animations (M4 roadmap):
// both are AI image-to-image / image-to-video features, and both carry the
// same named risk in the plan — "hands, object shapes and actions may get distorted" for restyling,
// "redrawing animation while keeping frames consistent is very hard" for generated clips. So both are built around
// one rule, never relaxed: the ORIGINAL asset is never replaced until a human
// approves the AI's result; rejecting always leaves the original exactly as
// it was. Neither runs during a live class — the plan: "batch-generated, reviewed and
// cached during lesson prep, not generated live in class, because it's slow and expensive and the motion may come out wrong" — so there is no
// client-facing trigger for either, only the batch/review pipeline below.

import type { Asset } from './types';

export interface RestyleProposal {
  assetId: string;
  /** The new, same-brand-style picture — never trusted until reviewed. */
  proposedUri: string;
  styleVersion: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export function proposeRestyle(assetId: string, proposedUri: string, styleVersion: string, now: number): RestyleProposal {
  return { assetId, proposedUri, styleVersion, status: 'pending', createdAt: now };
}

/** Folds a reviewed proposal into the asset it targets. Rejecting changes nothing — fall back to the original. */
export function applyRestyleDecision(asset: Asset, proposal: RestyleProposal, decision: 'approved' | 'rejected'): Asset {
  if (proposal.assetId !== asset.id) return asset;
  if (decision === 'rejected') return asset;
  return { ...asset, uri: proposal.proposedUri, svg: undefined, styleVersion: proposal.styleVersion };
}

export interface VideoGenJob {
  assetId: string;
  /** The action word this clip is meant to teach, e.g. "run". */
  action: string;
  status: 'queued' | 'generated' | 'approved' | 'rejected';
  resultUri: string | null;
  createdAt: number;
}

export function queueVideoGen(assetId: string, action: string, now: number): VideoGenJob {
  return { assetId, action, status: 'queued', resultUri: null, createdAt: now };
}

/** A generated job needs a result before it can be reviewed at all. */
export function markGenerated(job: VideoGenJob, resultUri: string): VideoGenJob {
  return { ...job, status: 'generated', resultUri };
}

/** Only an approved, generated job ever becomes the asset's playable clip — never live, never unreviewed. */
export function applyVideoGenDecision(asset: Asset, job: VideoGenJob, decision: 'approved' | 'rejected'): Asset {
  if (job.assetId !== asset.id) return asset;
  if (decision !== 'approved' || job.status !== 'generated' || !job.resultUri) return asset;
  return { ...asset, kind: 'video', uri: job.resultUri, svg: undefined };
}
