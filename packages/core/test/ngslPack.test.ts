import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bestAsset, buildIndex } from '../src/match';
import { isFunctionWord } from '../src/text';
import type { ContentPack } from '../src/types';
import { devPack } from './fixtures';

// Preset base (the plan): the generated everyday-English pack. It is machine-matched,
// so these are the invariants that keep a bad generation run from shipping.
const ngsl = JSON.parse(
  readFileSync(new URL('../../../content/packs/ngsl-core/pack.json', import.meta.url), 'utf8'),
) as ContentPack;

const wordlist = JSON.parse(
  readFileSync(new URL('../../../content/wordlists/ngsl.json', import.meta.url), 'utf8'),
) as { words: string[]; license: string };

describe('ngsl-core pack', () => {
  it('carries real pictures and its attribution', () => {
    expect(ngsl.assets.length).toBeGreaterThan(100);
    for (const a of ngsl.assets) {
      expect(a.svg, `${a.id} has no picture`).toContain('<svg');
      expect(a.words.length).toBeGreaterThan(0);
      expect(a.source.license).toBeTruthy();
    }
    expect(wordlist.license).toBe('CC BY-SA 4.0');
  });

  it('never pictures a function word (the plan\'s rule 4)', () => {
    const pictured = ngsl.assets.flatMap((a) => a.words);
    expect(pictured.filter(isFunctionWord)).toEqual([]);
  });

  it('only contains words that are actually on the NGSL list', () => {
    const list = new Set(wordlist.words);
    const stray = ngsl.assets.flatMap((a) => a.words).filter((w) => !list.has(w));
    expect(stray).toEqual([]);
  });

  it('does not collide with the hand-curated dev pack on asset ids', () => {
    const devIds = new Set(devPack.assets.map((a) => a.id));
    expect(ngsl.assets.filter((a) => devIds.has(a.id))).toEqual([]);
  });

  it('leaves the hand-curated picture in charge of words both packs cover', () => {
    const index = buildIndex([devPack, ngsl]);
    // "cup" is curated in the dev pack; whatever NGSL matched, the dev one
    // must still be the one the bridge reaches for first.
    const cup = index.byWord.get('cup');
    expect(cup?.[0]?.id).toBe('cup-with-straw');
  });

  it('a pending machine match never outranks a checked picture, even on an exact label hit', () => {
    const index = buildIndex([devPack, ngsl]);
    // dev-core's office-building covers "work" among its words; the NGSL
    // pack matched "work" to a briefcase whose label is literally "work".
    // The checked picture has to win anyway, or importing a pack would
    // quietly downgrade curated choices.
    const forWork = index.byWord.get('work') ?? [];
    expect(forWork.length).toBeGreaterThan(1);
    expect(forWork.some((a) => a.review === 'pending' && a.label === 'work')).toBe(true);
    expect(bestAsset('work', index)?.review).toBe('approved');
  });

  it('tags every picture with a backend CLB level, never shown to a learner', () => {
    for (const a of ngsl.assets) expect([1, 2, 3]).toContain(a.clb);
  });
});
