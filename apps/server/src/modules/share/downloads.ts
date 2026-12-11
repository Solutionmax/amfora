import { prisma } from "../../shared/prisma";

/**
 * Downloads per share of one maker, counted from the activity log: every counted download through a
 * share writes a `share.downloaded` line with the share as its subject. The log keeps lines for its
 * retention period and folds repeats by the same visitor within the hour, so this is what the log
 * still holds, not a lifetime total. Shares without a line are left out; read them as 0.
 */
export async function downloadsPerShare(ownerId: string): Promise<Map<string, number>> {
  const groups = await prisma.activityEvent.groupBy({
    by: ["subjectId"],
    where: { action: "share.downloaded", ownerId, subjectId: { not: null } },
    _count: { _all: true },
  });
  return new Map(groups.flatMap((group) => (group.subjectId ? [[group.subjectId, group._count._all] as const] : [])));
}
