"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { onePerBlock, type BlockOutcome } from "@/lib/block-save";

/** How long Save stays a green Saved before the line under the block closes. */
const SAVED_MS = 1900;

const without = (outcomes: Record<string, BlockOutcome>, id: string) => {
  if (!(id in outcomes)) return outcomes;
  const rest = { ...outcomes };
  delete rest[id];
  return rest;
};

/**
 * What the last save left on each block of a form, by block id: saving, saved (for a moment),
 * failed with a reason, or held back by a value that is not allowed.
 */
export function useBlockOutcomes() {
  const [outcomes, setOutcomes] = useState<Record<string, BlockOutcome>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // A ref, not the outcomes of the last render: a double Enter comes before React draws "saving".
  const [start] = useState(onePerBlock);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);

  const set = useCallback((id: string, outcome: BlockOutcome | null) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setOutcomes((current) => (outcome ? { ...current, [id]: outcome } : without(current, id)));
    if (outcome?.kind !== "saved") return;
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        setOutcomes((current) => (current[id]?.kind === "saved" ? without(current, id) : current));
      }, SAVED_MS)
    );
  }, []);

  /** A field in the block changed: the line follows the changes again, unless a save is running. */
  const touch = useCallback((id: string) => {
    setOutcomes((current) => (current[id]?.kind === "saving" ? current : without(current, id)));
  }, []);

  /** Runs one save of a block and leaves its outcome. True when it worked; false at once while one runs. */
  const run = useCallback(
    async (id: string, save: () => Promise<void>, reasonOf: (error: unknown) => string): Promise<boolean> => {
      const running = start(id, async () => {
        set(id, { kind: "saving" });
        try {
          await save();
          set(id, { kind: "saved" });
          return true;
        } catch (error) {
          set(id, { kind: "error", reason: reasonOf(error) });
          return false;
        }
      });
      return running ?? false;
    },
    [set, start]
  );

  return { outcomes, set, touch, run };
}
