import { dayLabel } from "@/app/activity/lib/activity-events";
import { isUsedUp, type ViewLimited } from "@/components/general/share-status";

/** What others did to your links: the lines worth a look on the day they happen. */
export const TODAY_ACTIONS: readonly string[] = [
  "share.downloaded",
  "share.opened",
  "share.password_failed",
  "receive.files_received",
  "secret.opened",
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** Links ending within this many days show under Coming up. */
export const COMING_UP_DAYS = 10;

/** Today's lines by others, newest first, at most `limit`. */
export function todayEvents<T extends { action: string; createdAt: string }>(
  events: readonly T[],
  now: Date,
  limit = 5
): T[] {
  return events
    .filter((event) => TODAY_ACTIONS.includes(event.action) && dayLabel(new Date(event.createdAt), now) === "today")
    .slice(0, limit);
}

export interface ComingUpItem {
  kind: "share" | "receive";
  id: string;
  name: string | null;
  ends: Date;
  /** Views of a share, files received through a receive link. */
  count: number;
}

interface ShareLike extends ViewLimited {
  id: string;
  name: string | null;
  expiration: string | null;
  views: number;
}

interface ReceiveLike {
  id: string;
  name: string | null;
  expiration: string | null;
  isActive: boolean;
  files?: unknown[];
}

const endsWithin = (expiration: string | null, now: Date, days: number): Date | null => {
  if (!expiration) return null;
  const ends = new Date(expiration);
  const left = ends.getTime() - now.getTime();
  return left > 0 && left <= days * MS_PER_DAY ? ends : null;
};

/** Open shares and receive links that end within `days`, soonest first. A paused link and a used up share are left out. */
export function comingUp(
  shares: readonly ShareLike[],
  links: readonly ReceiveLike[],
  now: Date,
  days = COMING_UP_DAYS,
  limit = 4
): ComingUpItem[] {
  const items: ComingUpItem[] = [];
  for (const share of shares) {
    const ends = isUsedUp(share) ? null : endsWithin(share.expiration, now, days);
    if (ends) items.push({ kind: "share", id: share.id, name: share.name, ends, count: share.views });
  }
  for (const link of links) {
    const ends = link.isActive ? endsWithin(link.expiration, now, days) : null;
    if (ends) items.push({ kind: "receive", id: link.id, name: link.name, ends, count: link.files?.length ?? 0 });
  }
  return items.sort((a, b) => a.ends.getTime() - b.ends.getTime()).slice(0, limit);
}

/** "today", "tomorrow" or "date": how the end of a link reads, by the reader's calendar. */
export function whenItEnds(ends: Date, now: Date): "today" | "tomorrow" | "date" {
  const label = dayLabel(now, ends);
  // dayLabel answers "yesterday" when the first day is the one before the second: now is then the day before the end.
  if (label === "today") return "today";
  return label === "yesterday" ? "tomorrow" : "date";
}
