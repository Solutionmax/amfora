import type { Prisma } from "@prisma/client";

import { prisma } from "../../shared/prisma";
import { defaultStorageLimit, exceedsLimit, groupStorageLimitOf } from "./limit";

type DB = Prisma.TransactionClient;
export async function ownerUsage(ownerId: string, db: DB = prisma, exceptObject?: string): Promise<bigint> {
  const files = await db.file.aggregate({ where: { userId: ownerId }, _sum: { size: true } });
  const received = await db.reverseShareFile.aggregate({
    where: { reverseShare: { creatorId: ownerId } },
    _sum: { size: true },
  });
  const reserved = await db.uploadReservation.aggregate({
    where: { ownerId, ...(exceptObject ? { objectName: { not: exceptObject } } : {}) },
    _sum: { size: true },
  });
  const grants = await db.reverseUpload.findMany({
    where: {
      consumed: false,
      reverseShareId: {
        in: (await db.reverseShare.findMany({ where: { creatorId: ownerId }, select: { id: true } })).map((s) => s.id),
      },
    },
  });
  let legacy = 0n;
  for (const g of grants)
    if (
      g.objectName !== exceptObject &&
      !(await db.uploadReservation.findUnique({ where: { objectName: g.objectName } }))
    )
      legacy += g.size;
  return (files._sum.size ?? 0n) + (received._sum.size ?? 0n) + (reserved._sum.size ?? 0n) + legacy;
}
const add = (totals: Map<string, bigint>, owner: string, bytes: bigint | null | undefined) =>
  totals.set(owner, (totals.get(owner) ?? 0n) + (bytes ?? 0n));

/** What ownerUsage counts, for every owner at once: a few grouped queries instead of a handful per user. */
export async function usageByOwner(db: DB = prisma): Promise<Map<string, bigint>> {
  const [files, links, receivedByLink, reservations, grants] = await Promise.all([
    db.file.groupBy({ by: ["userId"], _sum: { size: true } }),
    db.reverseShare.findMany({ select: { id: true, creatorId: true } }),
    db.reverseShareFile.groupBy({ by: ["reverseShareId"], _sum: { size: true } }),
    db.uploadReservation.groupBy({ by: ["ownerId"], _sum: { size: true } }),
    db.reverseUpload.findMany({
      where: { consumed: false },
      select: { objectName: true, size: true, reverseShareId: true },
    }),
  ]);
  const totals = new Map<string, bigint>();
  const creatorOf = new Map(links.map((link) => [link.id, link.creatorId]));
  files.forEach((row) => add(totals, row.userId, row._sum.size));
  receivedByLink.forEach((row) => {
    const creator = creatorOf.get(row.reverseShareId);
    if (creator) add(totals, creator, row._sum.size);
  });
  reservations.forEach((row) => add(totals, row.ownerId, row._sum.size));
  // Reservations live for the length of an upload, so there are few of them.
  const reserved = new Set(
    grants.length
      ? (await db.uploadReservation.findMany({ select: { objectName: true } })).map((r) => r.objectName)
      : []
  );
  grants.forEach((grant) => {
    const creator = creatorOf.get(grant.reverseShareId);
    if (creator && !reserved.has(grant.objectName)) add(totals, creator, grant.size);
  });
  return totals;
}

// Acquire SQLite's write lock before reading quota, including across server processes.
export async function checkOwnerQuota(tx: DB, ownerId: string, size: bigint, exceptObject?: string) {
  await tx.user.update({ where: { id: ownerId }, data: { id: ownerId } });
  const user = await tx.user.findUniqueOrThrow({ where: { id: ownerId } });
  if (!user.isActive) throw new Error("Account is inactive");
  const limit = user.storageLimitBytes ?? (await groupStorageLimitOf(ownerId, tx)) ?? (await defaultStorageLimit(tx));
  const used = await ownerUsage(ownerId, tx, exceptObject);
  if (exceedsLimit(used + size, limit))
    throw new Error(
      `Insufficient storage space (quota). You have ${(Math.max(0, Number(limit - used)) / 1024 ** 2).toFixed(2)}MB available`
    );
}
export async function reserveUpload(
  ownerId: string,
  objectName: string,
  size: bigint,
  expiresAt: Date,
  uploadId?: string
) {
  if (size < 0n) throw new Error("Invalid file size");
  await prisma.$transaction(
    async (tx) => {
      await checkOwnerQuota(tx, ownerId, size);
      await tx.uploadReservation.create({ data: { ownerId, objectName, size, expiresAt, uploadId } });
    },
    { timeout: 30000 }
  );
}
