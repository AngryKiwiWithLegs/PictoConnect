import { describe, expect, it } from 'vitest';
import { estimateTasks } from '../src/taskTags';

describe('estimateTasks', () => {
  it('maps a known scene to its real-world tasks', () => {
    expect(estimateTasks(['clinic'])).toEqual(expect.arrayContaining(['describe symptoms', 'ask for help']));
  });

  it('dedupes tasks shared across multiple scenes', () => {
    expect(estimateTasks(['clinic', 'emergency']).filter((t) => t === 'ask for help')).toHaveLength(1);
  });

  it('contributes nothing for a scene with no known mapping, rather than guessing', () => {
    expect(estimateTasks(['weather'])).toEqual([]);
    expect(estimateTasks([])).toEqual([]);
  });
});
