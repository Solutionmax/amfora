/** What the Capio page works out from a capture and its link. Pure, so it is tested on its own. */

export type CaptureKind = "screenshot" | "recording" | "gif";
export type CaptureFilter = "all" | CaptureKind;

export const CAPTURE_FILTERS: readonly CaptureFilter[] = ["all", "screenshot", "recording", "gif"];

const RECORDING_EXTENSIONS: ReadonlySet<string> = new Set(["mp4", "mov", "m4v", "webm", "mkv", "avi"]);

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

interface LinkLike {
  alias: string | null;
  createdAt: string;
  expiration: string | null;
}

interface CaptureLike {
  id: string;
  name: string;
  extension: string;
  createdAt: string;
  sourceLabel: string | null;
  keepAfterLink: boolean;
  link: LinkLike | null;
}

/** A GIF is a GIF, a video is a recording, anything else a screenshot. */
export function captureKind(extension: string): CaptureKind {
  const ext = extension.replace(/^\./, "").toLowerCase();
  if (ext === "gif") return "gif";
  return RECORDING_EXTENSIONS.has(ext) ? "recording" : "screenshot";
}

/**
 * The link Capio hands out, so copying here gives the same one: the picture itself for a
 * screenshot or GIF, the share page for a recording. Null when there is nothing to copy.
 */
export function captureUrl(origin: string, capture: Pick<CaptureLike, "id" | "extension" | "link">): string | null {
  if (captureKind(capture.extension) !== "recording") return `${origin}/e/${encodeURIComponent(capture.id)}`;
  const alias = capture.link?.alias;
  return alias ? `${origin}/s/${encodeURIComponent(alias)}` : null;
}

export type LinkState =
  | {
      state: "open";
      /** Milliseconds until the link ends; null for a link without an end date. */
      leftMs: number | null;
      /** How much of the link's lifetime is left, 0 to 1; null without an end date. */
      fraction: number | null;
    }
  | { state: "ended" }
  | { state: "kept" };

/** Open while the newest link has not ended; after that kept or ended, as the owner chose. */
export function linkState(capture: Pick<CaptureLike, "link" | "keepAfterLink">, now: Date): LinkState {
  const link = capture.link;
  const end = link?.expiration ? new Date(link.expiration).getTime() : null;
  if (link && (end === null || end > now.getTime())) {
    if (end === null) return { state: "open", leftMs: null, fraction: null };
    const leftMs = end - now.getTime();
    const lifetime = end - new Date(link.createdAt).getTime();
    const fraction = lifetime > 0 ? Math.min(1, Math.max(0, leftMs / lifetime)) : 0;
    return { state: "open", leftMs, fraction };
  }
  return capture.keepAfterLink ? { state: "kept" } : { state: "ended" };
}

export type TimeLeft =
  | { unit: "days"; days: number; hours: number }
  | { unit: "hours"; hours: number }
  | { unit: "minutes"; minutes: number };

/** "6d 23h" while there are days left, then "19h", then minutes. Rounded down, at least one minute. */
export function timeLeft(ms: number): TimeLeft {
  const days = Math.floor(ms / MS_PER_DAY);
  const hours = Math.floor((ms % MS_PER_DAY) / MS_PER_HOUR);
  if (days >= 1) return { unit: "days", days, hours };
  if (hours >= 1) return { unit: "hours", hours };
  return { unit: "minutes", minutes: Math.max(1, Math.floor(ms / MS_PER_MINUTE)) };
}

/** How many days a link stays open, from its start to its end; null when it has no end. */
export function lifetimeDays(link: LinkLike | null): number | null {
  if (!link?.expiration) return null;
  const days = Math.round((new Date(link.expiration).getTime() - new Date(link.createdAt).getTime()) / MS_PER_DAY);
  return days >= 1 ? days : null;
}

/** The captures of one kind whose name holds the search words. */
export function filterCaptures<C extends CaptureLike>(
  captures: readonly C[],
  filter: CaptureFilter,
  query: string
): C[] {
  const words = query.trim().toLowerCase();
  return captures.filter(
    (capture) =>
      (filter === "all" || captureKind(capture.extension) === filter) &&
      (!words || capture.name.toLowerCase().includes(words))
  );
}

/** How many captures each filter tab holds. */
export function countByKind(captures: readonly CaptureLike[]): Record<CaptureFilter, number> {
  const counts: Record<CaptureFilter, number> = { all: captures.length, screenshot: 0, recording: 0, gif: 0 };
  for (const capture of captures) counts[captureKind(capture.extension)] += 1;
  return counts;
}

/**
 * The newest capture made with a key (captures are newest first). A capture remembers the
 * name of its key, so with one Capio key every capture is its own.
 */
export function newestCaptureOf<C extends CaptureLike>(
  key: { name: string },
  keyCount: number,
  captures: readonly C[]
): C | null {
  return (keyCount <= 1 ? captures[0] : captures.find((capture) => capture.sourceLabel === key.name)) ?? null;
}

/** Minutes and seconds of a recording: "0:42", "1:57". */
export function formatDuration(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Whether two moments fall on the same day for the viewer. */
export const isSameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
