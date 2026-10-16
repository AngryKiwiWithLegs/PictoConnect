// Three-dimensional index - task dimension (the plan's "three-dimensional index": "Task (what needs doing): asking the way, asking for help, describing
// symptoms, asking prices, saying no, apologizing and so on"). There's no existing tagged dataset to
// import, so — same posture as clb.ts's difficulty estimate — this is a
// deliberately simple, documented heuristic that reads the already-tracked
// `scenes` dimension and guesses which real-world errands it supports.
// Backend reference only, refined by a human content maintainer later, not
// authoritative, never shown in the UI.

const SCENE_TASKS: Readonly<Record<string, readonly string[]>> = {
  shopping: ['ask price', 'ask for help'],
  food: ['ask for help'],
  home: ['ask for help'],
  school: ['ask for help', 'ask directions'],
  work: ['ask for help'],
  clinic: ['describe symptoms', 'ask for help'],
  transit: ['ask directions'],
  clothes: ['ask price'],
  feelings: ['describe symptoms', 'refuse'],
  emergency: ['ask for help', 'describe symptoms'],
};

/** Dedupes across however many scenes an asset has; unknown scenes (weather, animals, ...) contribute nothing rather than a guess. */
export function estimateTasks(scenes: string[]): string[] {
  const tasks = new Set<string>();
  for (const scene of scenes) {
    for (const t of SCENE_TASKS[scene] ?? []) tasks.add(t);
  }
  return [...tasks];
}
