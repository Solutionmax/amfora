/**
 * Saving a settings block on its own: what changed in it, what to send, and what the line under it
 * (components/ui/block-save.tsx) shows. A block is one FormSection: its fields save together and
 * never with the fields of another block.
 */

/** What the line under a block shows. Idle: nothing, the line is closed. */
export type BlockSaveState = "idle" | "dirty" | "saving" | "saved" | "error" | "invalid";

/** What the last save left on a block. Without one the line follows the changes alone. */
export type BlockOutcome =
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "error"; reason: string }
  | { kind: "invalid" };

type Values = Readonly<Record<string, string | undefined>>;

const text = (value: string | undefined) => value ?? "";

export function blockState(outcome: BlockOutcome | undefined, changes: number): BlockSaveState {
  if (outcome) return outcome.kind;
  return changes > 0 ? "dirty" : "idle";
}

/** The keys whose value in the form differs from the stored value, both as the form shows them. */
export function changedKeys(keys: readonly string[], current: Values, stored: Values): string[] {
  return keys.filter((key) => text(current[key]) !== text(stored[key]));
}

/**
 * After the stored values change (another block was saved, say): every field nobody touched takes
 * the new stored value, every field being edited keeps what was typed. `sent` holds what a save just
 * wrote, as the form showed it: when the stored value did change, a field still showing what was
 * sent takes what the server stored, so a value the server stores a little differently (trimmed,
 * rounded) does not count as a new change.
 */
export function rebaseValues(
  previous: Values,
  next: Values,
  current: Values,
  sent: Values = {}
): Record<string, string> {
  return Object.fromEntries(
    Object.keys(next).map((key) => {
      const untouched =
        !(key in previous) ||
        !(key in current) ||
        text(current[key]) === text(previous[key]) ||
        (key in sent && text(next[key]) !== text(previous[key]) && text(current[key]) === text(sent[key]));
      return [key, untouched ? text(next[key]) : text(current[key])];
    })
  );
}

/**
 * What one block sends: only its own keys, written the way the server stores them, and only those
 * the server does not have yet. `stored` holds the values as stored, not as shown.
 */
export function blockWrites(
  keys: readonly string[],
  current: Values,
  stored: Values,
  toStored: (key: string, value: string) => string = (_key, value) => value
): { key: string; value: string }[] {
  return keys
    .map((key) => ({ key, value: toStored(key, text(current[key])) }))
    .filter((write) => write.value !== text(stored[write.key]));
}

/**
 * One save per block at a time. `start` runs the task unless one for the same block still runs (a
 * double Enter, a held key); then it returns null at once and nothing is sent twice.
 */
export function onePerBlock() {
  const running = new Set<string>();
  return function start<T>(id: string, task: () => Promise<T>): Promise<T> | null {
    if (running.has(id)) return null;
    running.add(id);
    return task().finally(() => running.delete(id));
  };
}

/**
 * Writes, then reads again what depends on the write. Only a failing write fails the save: the data
 * is stored, so a refresh that fails afterwards is reported to `onRefreshError` and nothing more.
 */
export async function writeThenRefresh(
  write: () => Promise<unknown>,
  refreshes: readonly (() => Promise<unknown>)[],
  onRefreshError: (error: unknown) => void
): Promise<void> {
  await write();
  for (const refresh of refreshes) {
    try {
      await refresh();
    } catch (error) {
      onRefreshError(error);
    }
  }
}

/** A request that never got an answer (offline, timed out) rather than one the server refused. */
export function isNoAnswer(error: unknown): boolean {
  return !(error as { response?: unknown } | null)?.response;
}

/** Inputs where Enter does something of its own; everywhere else in a block Enter saves it. */
const OWN_ENTER = new Set(["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"]);

/** A native colour picker or list closes on Escape itself; that Escape is not for the block. */
const ownsEscape = (target: { tagName: string; type?: string } | null) => {
  const tag = target?.tagName.toUpperCase();
  return tag === "SELECT" || (tag === "INPUT" && (target?.type ?? "").toLowerCase() === "color");
};

/**
 * A key pressed inside a block: Enter in a text field saves the block, Escape puts the block back.
 * Nothing when something else already handled the key, such as an open list closing on Escape.
 */
export function blockKeyAction(
  event: { key: string; defaultPrevented: boolean; isComposing?: boolean },
  target: { tagName: string; type?: string } | null
): "save" | "discard" | null {
  if (event.defaultPrevented || event.isComposing) return null;
  if (event.key === "Escape") return ownsEscape(target) ? null : "discard";
  if (event.key !== "Enter" || !target || target.tagName.toUpperCase() !== "INPUT") return null;
  return OWN_ENTER.has((target.type ?? "text").toLowerCase()) ? null : "save";
}

/** The two sides of a change for the leaving dialog; long values are left out. */
export function changeSides(from: string | null, to: string | null, max = 40): { from?: string; to?: string } {
  if (from === null || to === null || from.length > max || to.length > max) return {};
  return { from, to };
}
