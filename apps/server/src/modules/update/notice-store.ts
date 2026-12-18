import { prisma } from "../../shared/prisma";
import { RecentUpdate, UPDATED_NOTICE_DAYS } from "./notice";
import { isLaterBuild } from "./version";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Notes the version this start runs, once per version. Called at every start of the server,
 * after the schema push of the container: the first start on a newer version is the moment an
 * update finished, and that is what the green "Updated" notice tells the administrators.
 */
export async function recordVersionStart(version: string | null, now: Date = new Date()): Promise<void> {
  if (!version) return;

  const last = await prisma.versionStart.findFirst({ orderBy: { startedAt: "desc" } });
  if (last?.version === version) return;

  // Before 2.6.0 nothing was kept. An installation that already has accounts ran an older
  // version before this one; a new installation starts with none.
  const previous = last?.version ?? null;
  const isUpdate = last ? isLaterBuild(version, last.version) : (await prisma.user.count()) > 0;

  await prisma.versionStart.upsert({
    where: { version },
    create: { version, previous, isUpdate, startedAt: now },
    update: { previous, isUpdate, startedAt: now },
  });
}

/** The update to the running version, while it is less than UPDATED_NOTICE_DAYS old. */
export async function recentUpdate(version: string | null, now: Date = new Date()): Promise<RecentUpdate | null> {
  if (!version) return null;

  const start = await prisma.versionStart.findUnique({ where: { version } });
  if (!start?.isUpdate) return null;
  if (now.getTime() - start.startedAt.getTime() > UPDATED_NOTICE_DAYS * MS_PER_DAY) return null;

  return { version: start.version, previous: start.previous, at: start.startedAt };
}

/** Which of these notice ids this administrator has closed. */
export async function dismissedNotices(userId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();

  const rows = await prisma.updateNoticeDismissal.findMany({
    where: { userId, noticeId: { in: ids } },
    select: { noticeId: true },
  });

  return new Set(rows.map((row) => row.noticeId));
}

/** Keeps a notice closed for this administrator. Closing it twice is the same as once. */
export async function dismissNotice(userId: string, noticeId: string): Promise<void> {
  await prisma.updateNoticeDismissal.upsert({
    where: { userId_noticeId: { userId, noticeId } },
    create: { userId, noticeId },
    update: {},
  });
}
