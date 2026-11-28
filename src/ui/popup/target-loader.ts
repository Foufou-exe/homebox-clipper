/*
 * Reads of the summary that belong to the target instance (spec 016, research R7): the target and its generation are
 * captured before the read; without a target nothing is read; an answer, or a failure, for a former generation is
 * ignored (US3-8). Pure helper: no network of its own, nothing logged.
 */

export interface TargetRead<T> {
  /** No target instance: nothing is read (no fallback). */
  none: () => void;
  /** The read itself, on the target captured at the start. */
  read: (instanceId: string) => Promise<T>;
  /** Answer of the current generation only; `instanceId` and `gen` are those captured at the start. */
  apply: (value: T, instanceId: string, gen: number) => void | Promise<void>;
  /** The read (or `apply`) threw while the generation is still the current one. */
  failed: () => void;
}

/** Binds the reads to the current target and generation of the summary. */
export function createTargetLoader(target: () => string | null, generation: () => number) {
  return async function load<T>(spec: TargetRead<T>): Promise<void> {
    const instanceId = target();
    const gen = generation();
    if (!instanceId) {
      spec.none();
      return;
    }
    try {
      const value = await spec.read(instanceId);
      if (gen !== generation()) return; // answer for a former target
      const applied = spec.apply(value, instanceId, gen);
      if (applied) await applied;
    } catch {
      if (gen === generation()) spec.failed();
    }
  };
}
