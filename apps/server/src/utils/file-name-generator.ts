import type { Prisma } from "@prisma/client";

import { MAX_NAME_LENGTH } from "../shared/item-name";
import { prisma } from "../shared/prisma";
import { notDeleted } from "../shared/trash";

/** Inside a transaction that already wrote, two requests at the same time cannot pick the same name. */
type Db = Prisma.TransactionClient;

/** Moves can arrive together while the database takes one at a time, so the last one may have to wait. */
export const MOVE_TRANSACTION = { maxWait: 30_000, timeout: 30_000 };

/** The name as it is for 0, then "name (1).txt", "name (2).txt", cut so the whole still fits. */
export function numberedName(baseName: string, extension: string, number: number): string {
  // A name without an extension must not end in a dot.
  const ending = `${number > 0 ? ` (${number})` : ""}${extension ? `.${extension}` : ""}`;
  if (number === 0 || baseName.length + ending.length <= MAX_NAME_LENGTH) return `${baseName}${ending}`;
  const cut = baseName.slice(0, Math.max(1, MAX_NAME_LENGTH - ending.length));
  // Never half of a character that takes two places.
  return `${cut.replace(/[\uD800-\uDBFF]$/, "")}${ending}`;
}

async function firstFree(
  baseName: string,
  extension: string,
  isTaken: (name: string) => Promise<boolean>
): Promise<string> {
  for (let number = 0; ; number++) {
    const name = numberedName(baseName, extension, number);
    if (!(await isTaken(name))) return name;
  }
}

/**
 * A name no other file of the user has in that folder: the name itself, or "file (1).txt",
 * "file (2).txt". `excludeFileId` is the file that is renamed or moved.
 */
export async function generateUniqueFileName(
  baseName: string,
  extension: string,
  userId: string,
  folderId: string | null | undefined,
  excludeFileId?: string,
  db: Db = prisma
): Promise<string> {
  return firstFree(baseName, extension, async (name) => {
    const other = await db.file.findFirst({
      where: {
        name,
        userId,
        folderId: folderId || null,
        ...(excludeFileId ? { id: { not: excludeFileId } } : {}),
        ...notDeleted,
      },
      select: { id: true },
    });
    return other !== null;
  });
}

/** The same for a folder: "folder (1)", "folder (2)". */
export async function generateUniqueFolderName(
  name: string,
  userId: string,
  parentId: string | null | undefined,
  excludeFolderId?: string,
  db: Db = prisma
): Promise<string> {
  return firstFree(name, "", async (candidate) => {
    const other = await db.folder.findFirst({
      where: {
        name: candidate,
        userId,
        parentId: parentId || null,
        ...(excludeFolderId ? { id: { not: excludeFolderId } } : {}),
        ...notDeleted,
      },
      select: { id: true },
    });
    return other !== null;
  });
}

/**
 * Parses a filename into base name and extension
 *
 * @param filename - The full filename with extension
 * @returns Object with baseName and extension
 */
export function parseFileName(filename: string): { baseName: string; extension: string } {
  const lastDotIndex = filename.lastIndexOf(".");

  if (lastDotIndex === -1 || lastDotIndex === 0) {
    // No extension or hidden file with no name before dot
    return {
      baseName: filename,
      extension: "",
    };
  }

  return {
    baseName: filename.substring(0, lastDotIndex),
    extension: filename.substring(lastDotIndex + 1),
  };
}
