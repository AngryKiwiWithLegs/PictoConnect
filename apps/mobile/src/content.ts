import { buildIndex, type Asset, type ContentPack } from '@briladder/core';
import devCore from '../../../content/packs/dev-core/pack.json';

// Packs bundled with the app. The tutor's own library will be added here as
// another pack; assets are referenced by id, so nothing else changes.
export const packs: ContentPack[] = [devCore as ContentPack];
export const index = buildIndex(packs);

export function assetById(id: string | null | undefined): Asset | null {
  return id ? (index.byId.get(id) ?? null) : null;
}
