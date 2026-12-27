import { prisma } from "../../shared/prisma";
import { notDeleted } from "../../shared/trash";
import { AuthService } from "../auth/service";
import { ConfigService } from "../config/service";
import { ownerUsage, usageByOwner } from "../storage/accounting";
import { defaultStorageLimit, groupLimitsByUser, resolveStorageLimit, type StorageLimitSource } from "../storage/limit";
import type { UserOverview } from "./admin-dto";

/** A refusal with an HTTP status and a code the web turns into words. */
export class AdminUserError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string
  ) {
    super(message);
  }
}

const SIGNED_IN = "account.signed_in";
const toNumber = (bytes: bigint | null) => (bytes === null ? null : Number(bytes));
const later = (a: Date | undefined, b: Date | null | undefined) => (!a || (b && b > a) ? (b ?? a) : a);

/**
 * When every user signed in last: the newest sign in line of the activity log, or the newest
 * session when the log was cleared or kept shorter.
 */
export async function lastSignInByUser(): Promise<Map<string, Date>> {
  const [events, sessions] = await Promise.all([
    prisma.activityEvent.groupBy({
      by: ["ownerId"],
      where: { action: SIGNED_IN, ownerId: { not: null } },
      _max: { createdAt: true },
    }),
    prisma.session.groupBy({ by: ["userId"], _max: { createdAt: true } }),
  ]);
  const result = new Map<string, Date>();
  events.forEach((row) => row.ownerId && row._max.createdAt && result.set(row.ownerId, row._max.createdAt));
  sessions.forEach((row) => {
    const newest = later(result.get(row.userId), row._max.createdAt);
    if (newest) result.set(row.userId, newest);
  });
  return result;
}

export interface UserListExtras {
  storageUsedBytes: number;
  effectiveStorageLimitBytes: number;
  storageLimitSource: StorageLimitSource;
  lastSignInAt: string | null;
}

/** Storage and last sign in for every user in the list, in a fixed number of queries. */
export async function userListExtras(
  users: ReadonlyArray<{ id: string; storageLimitBytes: bigint | number | null }>
): Promise<Map<string, UserListExtras>> {
  const [usage, groupLimits, fallback, signIns] = await Promise.all([
    usageByOwner(),
    groupLimitsByUser(),
    defaultStorageLimit(),
    lastSignInByUser(),
  ]);
  return new Map(
    users.map((user) => {
      const own = user.storageLimitBytes === null ? null : BigInt(user.storageLimitBytes);
      const group = groupLimits.get(user.id) ?? null;
      const source: StorageLimitSource = own !== null ? "own" : group !== null ? "group" : "default";
      return [
        user.id,
        {
          storageUsedBytes: Number(usage.get(user.id) ?? 0n),
          effectiveStorageLimitBytes: Number(own ?? group ?? fallback),
          storageLimitSource: source,
          lastSignInAt: signIns.get(user.id)?.toISOString() ?? null,
        },
      ];
    })
  );
}

async function storageOf(userId: string): Promise<UserOverview["storage"]> {
  const [used, shared, received, limit] = await Promise.all([
    ownerUsage(userId),
    prisma.file.aggregate({ where: { userId, shares: { some: {} }, ...notDeleted }, _sum: { size: true } }),
    prisma.reverseShareFile.aggregate({ where: { reverseShare: { creatorId: userId } }, _sum: { size: true } }),
    resolveStorageLimit(userId),
  ]);
  return {
    usedBytes: Number(used),
    sharedBytes: Number(shared._sum.size ?? 0n),
    receivedBytes: Number(received._sum.size ?? 0n),
    limitBytes: limit.bytes > 0n ? Number(limit.bytes) : null,
    limitSource: limit.source,
    ownLimitBytes: toNumber(limit.ownBytes),
    groupLimitBytes: toNumber(limit.groupBytes),
    defaultLimitBytes: Number(limit.defaultBytes),
  };
}

async function countsOf(userId: string): Promise<UserOverview["counts"]> {
  const now = new Date();
  const open = { OR: [{ expiration: null }, { expiration: { gt: now } }] };
  const [files, folders, openShares, openReceiveLinks, secrets] = await Promise.all([
    prisma.file.count({ where: { userId, ...notDeleted } }),
    prisma.folder.count({ where: { userId, ...notDeleted } }),
    prisma.share.count({ where: { creatorId: userId, ...open } }),
    prisma.reverseShare.count({ where: { creatorId: userId, isActive: true, ...open } }),
    prisma.secret.count({ where: { creatorId: userId, ciphertext: { not: null }, expiresAt: { gt: now } } }),
  ]);
  return { files, folders, openShares, openReceiveLinks, secrets };
}

async function signInOf(user: {
  id: string;
  password: string | null;
  twoFactorEnabled: boolean;
}): Promise<UserOverview["signIn"]> {
  const [passkeys, links, lastEvent, lastSession] = await Promise.all([
    prisma.passkey.findMany({
      where: { userId: user.id },
      select: { id: true, name: true, createdAt: true, lastUsedAt: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.userAuthProvider.findMany({
      where: { userId: user.id },
      select: { id: true, createdAt: true, authProvider: { select: { displayName: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.activityEvent.findFirst({
      where: { action: SIGNED_IN, ownerId: user.id },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, place: true },
    }),
    prisma.session.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);
  const lastSignIn = later(lastEvent?.createdAt, lastSession?.createdAt);
  return {
    hasPassword: !!user.password,
    twoFactorEnabled: user.twoFactorEnabled,
    passkeys: passkeys.map((key) => ({
      id: key.id,
      name: key.name,
      createdAt: key.createdAt.toISOString(),
      lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
    })),
    providers: links.map((link) => ({
      id: link.id,
      name: link.authProvider.displayName,
      linkedAt: link.createdAt.toISOString(),
    })),
    lastSignInAt: lastSignIn?.toISOString() ?? null,
    lastSignInPlace: lastEvent?.place ?? null,
  };
}

/** Everything the page of one user shows, besides what the users list already has. Null: no such user. */
export async function userOverview(id: string): Promise<UserOverview | null> {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return null;
  const [storage, counts, signIn, memberships] = await Promise.all([
    storageOf(id),
    countsOf(id),
    signInOf(user),
    prisma.groupMembership.findMany({
      where: { userId: id },
      select: { group: { select: { id: true, name: true, _count: { select: { members: true } } } } },
      orderBy: { group: { name: "asc" } },
    }),
  ]);
  return {
    user: {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      username: user.username,
      email: user.email,
      image: user.image,
      isAdmin: user.isAdmin,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    },
    storage,
    counts,
    signIn,
    groups: memberships.map(({ group }) => ({ id: group.id, name: group.name, memberCount: group._count.members })),
  };
}

/**
 * An administrator sends somebody the mail of "forgot password": the same token, link and mail.
 * Checked first, so no token is made for a mail that cannot go out.
 */
export async function sendResetLink(id: string): Promise<void> {
  const config = new ConfigService();
  const user = await prisma.user.findUnique({ where: { id }, select: { email: true, isActive: true } });
  if (!user) throw new AdminUserError("User not found", 404, "USER_NOT_FOUND");
  if ((await config.getValue("passwordAuthEnabled")) === "false") {
    throw new AdminUserError("Signing in with a password is switched off", 409, "PASSWORD_SIGN_IN_OFF");
  }
  if ((await config.getValue("smtpEnabled")) !== "true") {
    throw new AdminUserError("Sending email is switched off", 409, "EMAIL_OFF");
  }
  if (!user.isActive) throw new AdminUserError("This account is deactivated", 409, "USER_INACTIVE");
  try {
    await new AuthService().sendResetLink({ id, email: user.email });
  } catch (error) {
    console.error("Admin reset link:", error instanceof Error ? error.message : error);
    throw new AdminUserError("The email could not be sent", 502, "SEND_FAILED");
  }
}
