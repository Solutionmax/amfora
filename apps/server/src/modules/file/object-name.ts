import { randomUUID } from "node:crypto";

import { prisma } from "../../shared/prisma";

/**
 * A new place in storage for an upload. The file name stays out of it: storage takes 255 bytes for
 * one part of a name, which a name in another script reaches long before 255 characters.
 */
export const newUploadName = (userId: string) => `${userId}/${randomUUID()}`;

/**
 * The server hands out every upload name itself, below the id of the user; older versions put the
 * file name behind it. So a name is only accepted with the own user id as the first segment and a
 * rest without empty or dot segments.
 */
export function isOwnObjectName(userId: string, objectName: string): boolean {
  if (!userId || !objectName.startsWith(`${userId}/`)) return false;
  const rest = objectName.slice(userId.length + 1).split("/");
  return rest.every((part) => part !== "" && part !== "." && part !== "..");
}

/** Whether any file row, of any user, in the trash or not, already points to the object. */
export async function isObjectRegistered(objectName: string): Promise<boolean> {
  return (await prisma.file.count({ where: { objectName } })) > 0;
}
