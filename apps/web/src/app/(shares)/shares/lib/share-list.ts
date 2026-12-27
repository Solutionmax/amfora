import { isUsedUp, linkStatus, type ViewLimited } from "../../../../components/general/share-status";

export type ShareFilter = "all" | "active" | "expired";

export const SHARE_FILTERS: readonly ShareFilter[] = ["all", "active", "expired"];

interface Named extends ViewLimited {
  id: string;
  name: string | null;
  expiration: string | null;
}

interface FolderLike {
  id: string;
  parentId: string | null;
}

interface FileLike {
  id: string;
  folderId: string | null;
}

/** Active = visitors still get in. Expired = end date in the past, or all views taken. */
export function matchesFilter(share: Pick<Named, "expiration" | "views" | "security">, filter: ShareFilter): boolean {
  if (filter === "all") return true;
  const status = linkStatus(share);
  const isEnded = status === "expired" || status === "usedUp";
  return filter === "expired" ? isEnded : !isEnded;
}

export function filterShares<T extends Named>(shares: readonly T[], filter: ShareFilter, query: string): T[] {
  const needle = query.trim().toLowerCase();
  return shares.filter(
    (share) => matchesFilter(share, filter) && (!needle || (share.name ?? "").toLowerCase().includes(needle))
  );
}

/** The picked items that are in the list now. Picks hidden by a filter or search are not acted on. */
export function pickedAmong<T extends { id: string }>(listed: readonly T[], picked: ReadonlySet<string>): T[] {
  return listed.filter((item) => picked.has(item.id));
}

export type SelectionState = "none" | "some" | "all";

/** What the box above the list shows: every listed share picked, some picked, or none. */
export function selectionState(listed: readonly string[], picked: ReadonlySet<string>): SelectionState {
  if (listed.length > 0 && listed.every((id) => picked.has(id))) return "all";
  return picked.size > 0 ? "some" : "none";
}

/**
 * Picks every listed share and keeps what was picked under another filter. When there is nothing
 * left to pick (all listed are picked, or nothing is listed) it clears the selection instead.
 */
export function toggleAll(listed: readonly string[], picked: ReadonlySet<string>): Set<string> {
  return listed.every((id) => picked.has(id)) ? new Set() : new Set([...picked, ...listed]);
}

export function shareUrl(origin: string, alias: string): string {
  return `${origin}/s/${alias}`;
}

/** Folders whose parent is not shared too, and files that are not inside a shared folder. */
export function topLevelItems<F extends FolderLike, L extends FileLike>(share: { folders: F[]; files: L[] }) {
  const folderIds = new Set(share.folders.map((folder) => folder.id));
  return {
    folders: share.folders.filter((folder) => !folder.parentId || !folderIds.has(folder.parentId)),
    files: share.files.filter((file) => !file.folderId || !folderIds.has(file.folderId)),
  };
}

/** A shared folder with every shared folder and file below it, so removing it leaves nothing behind. */
export function folderWithContents(share: { folders: FolderLike[]; files: FileLike[] }, folderId: string) {
  const folders = new Set([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const folder of share.folders) {
      if (folder.parentId && folders.has(folder.parentId) && !folders.has(folder.id)) {
        folders.add(folder.id);
        grew = true;
      }
    }
  }
  const files = share.files.filter((file) => file.folderId && folders.has(file.folderId)).map((file) => file.id);
  return { folders: [...folders], files };
}

/** Number of shared files inside a folder, at any depth. */
export function filesInFolder(share: { folders: FolderLike[]; files: FileLike[] }, folderId: string): number {
  return folderWithContents(share, folderId).files.length;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Value for an <input type="datetime-local"> in the viewer's own time zone. */
export function toLocalInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Parses the view-limit field: empty = no limit, otherwise a whole number of 1 or more. */
export function parseViewLimit(raw: string): { ok: true; value: number | null } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) return { ok: false };
  const value = Number(trimmed);
  return value >= 1 ? { ok: true, value } : { ok: false };
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export type ShareEnd = "none" | "ended" | "usedUp" | "today" | "tomorrow" | "date";

type Ending = ViewLimited & { expiration: string | null };

/** How the end of a share reads in the list: no end date, ended, used up, today, tomorrow or a date. */
export function shareEnd(share: Ending, now: Date): ShareEnd {
  const ends = share.expiration ? new Date(share.expiration) : null;
  if (ends && ends.getTime() <= now.getTime()) return "ended";
  if (isUsedUp(share)) return "usedUp";
  if (!ends) return "none";
  const days = Math.round((startOfDay(ends) - startOfDay(now)) / MS_PER_DAY);
  if (days === 0) return "today";
  return days === 1 ? "tomorrow" : "date";
}

/** Open shares first, ended ones after them; each part keeps its order. */
export function openFirst<T extends Ending>(shares: readonly T[], now: Date): T[] {
  const ended = (share: T) => ["ended", "usedUp"].includes(shareEnd(share, now));
  return [...shares.filter((share) => !ended(share)), ...shares.filter(ended)];
}

export interface ShareForm {
  name: string;
  description: string;
  /** datetime-local value, empty for no end date. */
  expiresAt: string;
  maxViews: string;
  groupId: string | null;
  /** Empty keeps the password as it is. */
  password: string;
}

export function formFromShare(share: {
  name: string | null;
  description: string | null;
  expiration: string | null;
  security?: { maxViews: number | null } | null;
  groupId?: string | null;
  group?: { id: string } | null;
}): ShareForm {
  return {
    name: share.name ?? "",
    description: share.description ?? "",
    expiresAt: share.expiration ? toLocalInputValue(new Date(share.expiration)) : "",
    maxViews: share.security?.maxViews ? String(share.security.maxViews) : "",
    groupId: share.groupId ?? share.group?.id ?? null,
    password: "",
  };
}

export interface ShareChanges {
  name?: string;
  description?: string;
  expiration?: string | null;
  maxViews?: number | null;
  groupId?: string | null;
}

/** Only what the form changed, ready for the update call; the view limit must be valid. */
export function changedFields(
  before: ShareForm,
  after: ShareForm
): { ok: true; changes: ShareChanges } | { ok: false } {
  const limit = parseViewLimit(after.maxViews);
  if (!limit.ok) return { ok: false };
  const changes: ShareChanges = {};
  if (after.name.trim() !== before.name.trim()) changes.name = after.name.trim();
  if (after.description !== before.description) changes.description = after.description;
  if (after.expiresAt !== before.expiresAt) {
    changes.expiration = after.expiresAt ? new Date(after.expiresAt).toISOString() : null;
  }
  if (after.maxViews.trim() !== before.maxViews.trim()) changes.maxViews = limit.value;
  if (after.groupId !== before.groupId) changes.groupId = after.groupId;
  return { ok: true, changes };
}
