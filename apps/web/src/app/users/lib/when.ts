/** Within this many minutes a sign in reads as "now". */
const NOW_MINUTES = 5;
const MINUTE = 60_000;

export type When =
  | { kind: "never" }
  | { kind: "now" }
  | { kind: "today"; at: Date }
  | { kind: "yesterday" }
  | { kind: "day"; at: Date; sameYear: boolean };

const dayStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** How long ago a moment was, in the words of the users list: now, today at, yesterday, or the day. */
export function whenOf(iso: string | null | undefined, now: Date = new Date()): When {
  if (!iso) return { kind: "never" };
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return { kind: "never" };
  if (now.getTime() - at.getTime() < NOW_MINUTES * MINUTE) return { kind: "now" };
  const days = Math.round((dayStart(now) - dayStart(at)) / (24 * 60 * MINUTE));
  if (days <= 0) return { kind: "today", at };
  if (days === 1) return { kind: "yesterday" };
  return { kind: "day", at, sameYear: at.getFullYear() === now.getFullYear() };
}
