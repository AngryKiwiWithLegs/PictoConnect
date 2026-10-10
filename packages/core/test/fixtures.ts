import { readFileSync } from 'node:fs';
import { buildIndex } from '../src/match';
import type { ContentPack } from '../src/types';

export const devPack = JSON.parse(
  readFileSync(new URL('../../../content/packs/dev-core/pack.json', import.meta.url), 'utf8'),
) as ContentPack;

export const index = buildIndex([devPack]);
