/**
 * Where a shared file shows on the public share page: inside its folder when that folder is
 * shared too, otherwise at the top. A file shared on its own from inside a folder that is not
 * part of the share would else be on no page at all.
 */
export function shownFolderOf(
  folderId: string | null | undefined,
  sharedFolderIds: ReadonlySet<string>
): string | null {
  return folderId && sharedFolderIds.has(folderId) ? folderId : null;
}
