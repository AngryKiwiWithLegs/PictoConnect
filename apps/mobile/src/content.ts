import { buildIndex, CURATION, type Asset, type ContentPack } from '@pictoconnect/core';
import devCore from '../../../content/packs/dev-core/pack.json';
import ngslCore from '../../../content/packs/ngsl-core/pack.json';
import newcomerCore from '../../../content/packs/newcomer-core/pack.json';
import iconsAll from '../../../content/packs/icons-all/pack.json';

// Packs bundled with the app. The tutor's own library will be added here as
// another pack; assets are referenced by id, so nothing else changes.
//
// Order is meaningful: a word covered by both packs keeps both as "Swap picture"
// candidates, but bestAsset falls back to the earliest one, so the
// hand-curated dev pack wins over the machine-matched NGSL pack (the plan's
// "preset base" — NGSL is the everyday-vocabulary floor, not a replacement for
// pictures a person has checked).
// icons-all goes last on purpose. It is the catch-all: every picture the app
// ships, indexed under the word that names it, so a concrete thing like
// "basketball" is never missing just because it fell outside a frequency list.
// Being last and review:'pending', it only ever answers for words the curated
// and NGSL packs have nothing for.
// newcomer-core sits ahead of icons-all because its pictures were chosen for
// the word (a pill for "pharmacy"), while icons-all only knows the word that
// names the picture. Both stay behind the curated packs.
export const packs: ContentPack[] = [
  devCore as ContentPack,
  ngslCore as ContentPack,
  newcomerCore as ContentPack,
  iconsAll as ContentPack,
];
export const index = buildIndex(packs, CURATION);

export function assetById(id: string | null | undefined): Asset | null {
  return id ? (index.byId.get(id) ?? null) : null;
}
