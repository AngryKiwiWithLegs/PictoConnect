// Style-transfer layer (M3 roadmap, the plan's "optional"): batch, prep-time only — never run
// during a class (the plan's "not generated live in class, because it's slow and expensive and the motion may come out wrong" is
// written about video generation but the same cost/latency/risk argument is
// why restyling is a prep-time CLI step too, not a live feature). This never
// edits a pack in place: it writes proposals to a review queue file, and a
// human decides approve/reject by editing that file before --apply folds the
// approved ones in — always keep the original, review after redrawing, and fall back to the original if it doesn't pass.
//
// Usage:
//   npm run pack:restyle -- --pack dev-core --style-guide "flat, hand-drawn, pastel"   (propose)
//   npm run pack:restyle -- --pack dev-core --apply                                     (apply reviewed decisions)
//
// Without PICTOCONNECT_IMAGEGEN_API_KEY + PICTOCONNECT_IMAGEGEN_MODEL set (in
// apps/server/.env, same convention as the AI/STT keys), --propose is a
// documented no-op: this feature has no image-generation provider connected
// yet, and the script says so plainly instead of pretending otherwise.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyRestyleDecision, proposeRestyle, type Asset, type ContentPack, type RestyleProposal } from '../packages/core/src/index';

const envFile = new URL('../apps/server/.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const hasFlag = (name: string) => process.argv.includes(`--${name}`);

const packId = arg('pack');
if (!packId) {
  console.error('usage: npm run pack:restyle -- --pack <pack-id> [--style-guide "..."] [--apply]');
  process.exit(1);
}

const packPath = join(import.meta.dirname, '..', 'content', 'packs', packId, 'pack.json');
if (!existsSync(packPath)) {
  console.error(`${packPath} does not exist`);
  process.exit(1);
}
const queuePath = join(import.meta.dirname, '..', 'content', 'packs', packId, 'restyle-queue.json');

interface ImageGenConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}
function loadImageGenConfig(): ImageGenConfig | null {
  const apiKey = process.env.PICTOCONNECT_IMAGEGEN_API_KEY?.trim() ?? '';
  const model = process.env.PICTOCONNECT_IMAGEGEN_MODEL?.trim() ?? '';
  if (!apiKey || !model) return null;
  return { baseUrl: process.env.PICTOCONNECT_IMAGEGEN_BASE_URL || 'https://apihub.agnes-ai.com/v1', apiKey, model };
}

/** The one call this whole pipeline is built around. Not implemented against any live provider yet — see the header comment. */
async function restyleOneImage(_cfg: ImageGenConfig, _asset: Asset, _styleGuide: string): Promise<string> {
  throw new Error('no image-generation provider is wired up yet — this is where its image-to-image call belongs once one is chosen');
}

async function propose() {
  const cfg = loadImageGenConfig();
  if (!cfg) {
    console.log('Image generation is not configured (set PICTOCONNECT_IMAGEGEN_API_KEY and PICTOCONNECT_IMAGEGEN_MODEL in apps/server/.env). Nothing to do — style transfer stays off, originals untouched.');
    return;
  }
  const styleGuide = arg('style-guide');
  if (!styleGuide) {
    console.error('propose mode needs --style-guide "..." (the plan: "also set up a style guide")');
    process.exit(1);
  }
  const pack: ContentPack = JSON.parse(readFileSync(packPath, 'utf8'));
  const queue: RestyleProposal[] = existsSync(queuePath) ? JSON.parse(readFileSync(queuePath, 'utf8')) : [];
  const already = new Set(queue.map((p) => p.assetId));
  let proposed = 0;
  for (const asset of pack.assets) {
    if (already.has(asset.id)) continue;
    try {
      const uri = await restyleOneImage(cfg, asset, styleGuide);
      queue.push(proposeRestyle(asset.id, uri, `${pack.version}-restyled`, Date.now()));
      proposed++;
    } catch (err) {
      console.error(`${asset.id}: ${(err as Error).message}`);
      break; // the provider call isn't implemented yet; stop instead of looping pointlessly over every asset
    }
  }
  writeFileSync(queuePath, JSON.stringify(queue, null, 2) + '\n');
  console.log(`${proposed} proposal(s) written to ${queuePath} — review each one (edit "status" to "approved" or "rejected"), then run --apply.`);
}

function apply() {
  if (!existsSync(queuePath)) {
    console.log(`no ${queuePath} — nothing proposed yet, run propose mode first`);
    return;
  }
  const pack: ContentPack = JSON.parse(readFileSync(packPath, 'utf8'));
  const queue: RestyleProposal[] = JSON.parse(readFileSync(queuePath, 'utf8'));
  let applied = 0;
  let rejected = 0;
  let stillPending = 0;
  pack.assets = pack.assets.map((asset) => {
    const proposal = queue.find((p) => p.assetId === asset.id && p.status !== 'pending');
    if (!proposal) {
      if (queue.some((p) => p.assetId === asset.id)) stillPending++;
      return asset;
    }
    if (proposal.status === 'approved') applied++;
    else rejected++;
    return applyRestyleDecision(asset, proposal, proposal.status as 'approved' | 'rejected');
  });
  writeFileSync(packPath, JSON.stringify(pack) + '\n');
  console.log(`applied ${applied}, rejected ${rejected} (originals kept), ${stillPending} still pending review.`);
}

if (hasFlag('apply')) await apply();
else await propose();
