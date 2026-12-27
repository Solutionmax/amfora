import type { Prisma } from "@prisma/client";

import { prisma } from "../../shared/prisma";
import { settingInUse } from "../config/settings";

type DB = Prisma.TransactionClient;

export type StorageLimitSource = "own" | "group" | "default";

export interface ResolvedStorageLimit {
  bytes: bigint;
  source: StorageLimitSource;
  ownBytes: bigint | null;
  groupBytes: bigint | null;
  defaultBytes: bigint;
}

/** The limit an administrator set for this user alone, or null when the installation default applies. */
export async function ownStorageLimitOf(userId: string): Promise<bigint | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { storageLimitBytes: true } });
  return user?.storageLimitBytes ?? null;
}

/** The highest limit among the groups the user is in. Null when none of them sets one. */
export async function groupStorageLimitOf(userId: string, db: DB = prisma): Promise<bigint | null> {
  const groups = await db.group.findMany({
    where: { members: { some: { userId } }, storageLimitBytes: { not: null } },
    select: { storageLimitBytes: true },
  });
  return groups.reduce<bigint | null>((highest, group) => {
    const limit = group.storageLimitBytes as bigint;
    return highest === null || limit > highest ? limit : highest;
  }, null);
}

/** The setting for everybody. 0 means no limit; a limit of a user or a group is always above 0. */
export async function defaultStorageLimit(db: DB = prisma): Promise<bigint> {
  const setting = await db.appConfig.findUnique({ where: { key: "maxTotalStoragePerUser" } });
  if (!setting) throw new Error("Configuration maxTotalStoragePerUser not found");
  return BigInt(settingInUse(setting.key, setting.value));
}

/**
 * What one user may store and why: the own limit an administrator set, else the highest limit of
 * their groups, else the setting maxTotalStoragePerUser of the installation.
 */
export async function resolveStorageLimit(userId: string, db: DB = prisma): Promise<ResolvedStorageLimit> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { storageLimitBytes: true } });
  const ownBytes = user?.storageLimitBytes ?? null;
  const [groupBytes, defaultBytes] = await Promise.all([groupStorageLimitOf(userId, db), defaultStorageLimit(db)]);

  if (ownBytes !== null) return { bytes: ownBytes, source: "own", ownBytes, groupBytes, defaultBytes };
  if (groupBytes !== null) return { bytes: groupBytes, source: "group", ownBytes, groupBytes, defaultBytes };
  return { bytes: defaultBytes, source: "default", ownBytes, groupBytes, defaultBytes };
}

/** Whether this many bytes in all is more than the limit. 0 is no limit. */
export const exceedsLimit = (bytes: bigint, limit: bigint) => limit > 0n && bytes > limit;

/** What one user may store, in bytes; 0 is no limit. See resolveStorageLimit for the order. */
export async function storageLimitOf(userId: string): Promise<bigint> {
  return (await resolveStorageLimit(userId)).bytes;
}

/** The highest group limit of every user who is in a group that sets one. */
export async function groupLimitsByUser(db: DB = prisma): Promise<Map<string, bigint>> {
  const memberships = await db.groupMembership.findMany({
    where: { group: { storageLimitBytes: { not: null } } },
    select: { userId: true, group: { select: { storageLimitBytes: true } } },
  });
  return memberships.reduce((limits, { userId, group }) => {
    const limit = group.storageLimitBytes as bigint;
    const current = limits.get(userId);
    return current === undefined || limit > current ? new Map(limits).set(userId, limit) : limits;
  }, new Map<string, bigint>());
}
