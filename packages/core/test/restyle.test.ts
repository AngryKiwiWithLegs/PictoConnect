import { describe, expect, it } from 'vitest';
import {
  applyRestyleDecision,
  applyVideoGenDecision,
  markGenerated,
  proposeRestyle,
  queueVideoGen,
  type RestyleProposal,
  type VideoGenJob,
} from '../src/restyle';
import type { Asset } from '../src/types';

const asset: Asset = {
  id: 'cup',
  kind: 'image',
  label: 'cup',
  words: ['cup'],
  concept: 'object',
  scenes: ['food'],
  targets: [],
  source: { origin: 'tutor', license: 'tutor-owned' },
  styleVersion: 'v1',
  review: 'approved',
  svg: '<svg/>',
};

describe('style transfer (restyle)', () => {
  it('a pending proposal never touches the asset', () => {
    const p = proposeRestyle('cup', 'data:image/png;base64,xx', 'v2', 1000);
    expect(p.status).toBe('pending');
    expect(applyRestyleDecision(asset, { ...p, status: 'pending' }, 'approved')).not.toBe(asset);
  });

  it('rejecting a proposal leaves the original asset exactly as it was (fall back to the original)', () => {
    const p: RestyleProposal = proposeRestyle('cup', 'data:image/png;base64,xx', 'v2', 1000);
    expect(applyRestyleDecision(asset, p, 'rejected')).toEqual(asset);
  });

  it('approving a proposal replaces the picture and drops the old inline svg', () => {
    const p: RestyleProposal = proposeRestyle('cup', 'data:image/png;base64,xx', 'v2', 1000);
    const next = applyRestyleDecision(asset, p, 'approved');
    expect(next.uri).toBe('data:image/png;base64,xx');
    expect(next.styleVersion).toBe('v2');
    expect(next.svg).toBeUndefined();
    expect(next.id).toBe('cup');
  });

  it('ignores a proposal meant for a different asset', () => {
    const p: RestyleProposal = proposeRestyle('other-asset', 'data:image/png;base64,xx', 'v2', 1000);
    expect(applyRestyleDecision(asset, p, 'approved')).toBe(asset);
  });
});

describe('video generation (batch, prep-time only)', () => {
  it('a queued job with no result cannot be approved into the asset', () => {
    const job: VideoGenJob = queueVideoGen('cup', 'drink', 1000);
    expect(applyVideoGenDecision(asset, job, 'approved')).toBe(asset);
  });

  it('rejecting a generated job leaves the original asset exactly as it was', () => {
    const job = markGenerated(queueVideoGen('cup', 'drink', 1000), 'data:video/mp4;base64,xx');
    expect(applyVideoGenDecision(asset, job, 'rejected')).toEqual(asset);
  });

  it('approving a generated job turns the asset into a video', () => {
    const job = markGenerated(queueVideoGen('cup', 'drink', 1000), 'data:video/mp4;base64,xx');
    const next = applyVideoGenDecision(asset, job, 'approved');
    expect(next.kind).toBe('video');
    expect(next.uri).toBe('data:video/mp4;base64,xx');
    expect(next.svg).toBeUndefined();
  });

  it('ignores a job meant for a different asset', () => {
    const job = markGenerated(queueVideoGen('other-asset', 'drink', 1000), 'data:video/mp4;base64,xx');
    expect(applyVideoGenDecision(asset, job, 'approved')).toBe(asset);
  });
});
