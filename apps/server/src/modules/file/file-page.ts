import { prisma } from "../../shared/prisma";
import { notDeleted } from "../../shared/trash";
import { isFolderIncludedInShare as isWithin } from "../folder/share-access";

type FolderNode = { id: string; name: string; parentId: string | null };

/** Where a file is below the folder the list starts at, or below its top folder: what the whole list says too. */
function pathBelow(folders: Map<string, FolderNode>, start: string | null, folderId: string | null, name: string) {
  const parts = [name];
  let folder = folderId ? folders.get(folderId) : undefined;
  while (folder && folder.id !== start && folder.parentId) {
    parts.unshift(folder.name);
    folder = folders.get(folder.parentId);
  }
  return parts.join("/");
}

/**
 * One page of a member's files, in the order of their id: a file that is deleted or added between
 * two pages never makes another one disappear from the list.
 */
export async function pageOfFiles(
  userId: string,
  place: { folderId: string | null; recursive: boolean },
  page: { limit: number; cursor?: string }
) {
  const { folderId, recursive } = place;
  const folders = recursive
    ? await prisma.folder.findMany({
        where: { userId, ...notDeleted },
        select: { id: true, name: true, parentId: true },
      })
    : [];
  const parents = new Map(folders.map((folder) => [folder.id, folder.parentId]));
  const isBelow = folderId && recursive;
  const top = new Set(folderId ? [folderId] : []);
  const below = new Set(folders.filter((folder) => isBelow && isWithin(folder.id, top, parents)).map(({ id }) => id));

  // The folders are compared here and not in the query: with a thousand of them in it the
  // database is asked in parts, and the first page is then not the first page.
  const candidates = await prisma.file.findMany({
    where: {
      userId,
      ...notDeleted,
      ...(recursive ? {} : { folderId }),
      ...(page.cursor ? { id: { gt: page.cursor } } : {}),
    },
    select: { id: true, folderId: true },
    orderBy: { id: "asc" },
    ...(isBelow ? {} : { take: page.limit + 1 }),
  });
  const found = isBelow ? candidates.filter((file) => file.folderId && below.has(file.folderId)) : candidates;
  const ids = found.slice(0, page.limit).map((file) => file.id);
  const rows = await prisma.file.findMany({ where: { id: { in: ids } } });
  const files = ids.flatMap((id) => rows.find((row) => row.id === id) ?? []);
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  return {
    files: files.map((file) => ({
      ...file,
      relativePath: recursive && file.folderId ? pathBelow(byId, folderId, file.folderId, file.name) : null,
    })),
    nextCursor: found.length > page.limit ? ids[ids.length - 1] : null,
  };
}
