import { prisma } from "../../shared/prisma";
import { notDeleted } from "../../shared/trash";
import { CAPIO } from "../api-key/client";

/** Captures shown at most; the totals count all of them. */
export const MAX_CAPTURES = 500;

/** The user's live files that came from Capio. */
const capturesOf = (userId: string) => ({ userId, source: CAPIO, ...notDeleted });

/** Cheap enough for the menu: whether Capio is connected, and how many captures there are. */
export async function capioStatus(userId: string) {
  const [keys, captures] = await Promise.all([
    prisma.apiKey.count({ where: { userId, client: CAPIO } }),
    prisma.file.count({ where: capturesOf(userId) }),
  ]);
  return { connected: keys > 0 || captures > 0, captures };
}

/** The newest share a capture is in, as the Capio page shows it. The password itself never leaves. */
function linkOf(
  shares: Array<{
    id: string;
    createdAt: Date;
    expiration: Date | null;
    views: number;
    alias: { alias: string } | null;
    security: { password: string | null };
  }>
) {
  const share = shares[0];
  if (!share) return null;
  return {
    shareId: share.id,
    alias: share.alias?.alias ?? null,
    createdAt: share.createdAt,
    expiration: share.expiration,
    views: share.views,
    hasPassword: Boolean(share.security.password),
  };
}

/** Keys recognised as Capio, the newest captures with their link, and totals for the page head. */
export async function capioOverview(userId: string, limit = MAX_CAPTURES) {
  const now = new Date();
  const [keys, files, count, bytes, openLinks] = await Promise.all([
    prisma.apiKey.findMany({
      where: { userId, client: CAPIO },
      select: {
        id: true,
        name: true,
        prefix: true,
        scope: true,
        clientVersion: true,
        clientPlatform: true,
        clientDevice: true,
        clientSeenAt: true,
        lastUsedAt: true,
      },
      orderBy: { clientSeenAt: "desc" },
    }),
    prisma.file.findMany({
      where: capturesOf(userId),
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), MAX_CAPTURES),
      select: {
        id: true,
        name: true,
        extension: true,
        size: true,
        objectName: true,
        createdAt: true,
        sourceLabel: true,
        keepAfterLink: true,
        folderId: true,
        shares: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            createdAt: true,
            expiration: true,
            views: true,
            alias: { select: { alias: true } },
            security: { select: { password: true } },
          },
        },
      },
    }),
    prisma.file.count({ where: capturesOf(userId) }),
    prisma.file.aggregate({ where: capturesOf(userId), _sum: { size: true } }),
    prisma.share.count({
      where: {
        creatorId: userId,
        source: CAPIO,
        OR: [{ expiration: null }, { expiration: { gt: now } }],
        files: { some: notDeleted },
      },
    }),
  ]);

  return {
    keys: keys.map(({ clientVersion, clientPlatform, clientDevice, clientSeenAt, ...key }) => ({
      ...key,
      version: clientVersion,
      platform: clientPlatform,
      device: clientDevice,
      clientSeenAt,
    })),
    captures: files.map(({ shares, size, ...file }) => ({ ...file, size: size.toString(), link: linkOf(shares) })),
    totals: { count, bytes: (bytes._sum.size ?? BigInt(0)).toString(), openLinks },
  };
}
