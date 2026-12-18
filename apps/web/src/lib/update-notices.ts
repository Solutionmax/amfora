import type { CornerNotice, NoticeLevel, UpdateLevel, UpdateStatus } from "@/http/endpoints/update";

/** The corner never holds more than this many update notices: one update level and the green one. */
export const MAX_CORNER_NOTICES = 2;

/** Settings, General, Version tells it all already, so the corner stays empty there. */
const SETTINGS_GENERAL = "/settings/general";

/** Top to bottom: what can be closed above, the most urgent nearest the corner, where it never moves. */
const ORDER: Record<NoticeLevel, number> = { updated: 0, available: 1, recommended: 2, required: 3 };

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function isSettingsGeneral(pathname: string): boolean {
  return pathname.replace(/\/+$/, "") === SETTINGS_GENERAL;
}

/**
 * The update notices for the corner of this page, top first. Administrators only, never on
 * Settings, General, and nothing about an update while one is being installed: the progress
 * dialog speaks then.
 */
export function cornerNoticesFor(input: {
  status: UpdateStatus | null;
  pathname: string;
  isAdmin: boolean;
}): CornerNotice[] {
  const { status, pathname, isAdmin } = input;
  if (!isAdmin || !status || isSettingsGeneral(pathname)) return [];

  const notices = (status.notices ?? []).filter((notice) => !status.applying || notice.level === "updated");

  return [...notices].sort((a, b) => ORDER[a.level] - ORDER[b.level]).slice(-MAX_CORNER_NOTICES);
}

/**
 * The level of the notice in the menu. It stays after the corner notice is closed, like the
 * dot on Updates in Pharos: that is what keeps the update from being forgotten.
 */
export function menuLevel(status: UpdateStatus | null): UpdateLevel | null {
  if (!status?.updateAvailable || status.applying) return null;
  return status.level && status.level !== "none" ? status.level : "available";
}

/**
 * How to say when the update happened: today or yesterday with a time, otherwise a date.
 * Calendar days in the browser's time zone, so 23:50 yesterday is yesterday.
 */
export function updatedWhen(at: Date, now: Date): { days: 0 | 1 } | null {
  const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(at)) / MS_PER_DAY);

  return days === 0 || days === 1 ? { days } : null;
}
