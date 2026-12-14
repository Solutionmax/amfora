import { prisma } from "../../shared/prisma";
import { notDeleted } from "../../shared/trash";
import { generateUniqueFolderName } from "../../utils/file-name-generator";

/** The folder in My Files that captures land in when Capio names no folder. */
export const CAPIO_FOLDER_NAME = "Capio";

/** One lookup or creation per user at a time, so two captures arriving together share one folder. */
const pending = new Map<string, Promise<{ id: string }>>();

async function findOrCreate(userId: string): Promise<{ id: string }> {
  // A folder in the trash does not count: the owner put it away, so a new one is made.
  const live = await prisma.folder.findFirst({
    where: { userId, parentId: null, name: CAPIO_FOLDER_NAME, ...notDeleted },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (live) return live;

  return prisma.folder.create({
    data: {
      name: await generateUniqueFolderName(CAPIO_FOLDER_NAME, userId, null),
      objectName: `folders/${Date.now()}-${CAPIO_FOLDER_NAME}`,
      userId,
    },
    select: { id: true },
  });
}

/** The live folder named Capio at the top of the user's files, made when there is none. */
export function capioFolderOf(userId: string): Promise<{ id: string }> {
  const running = pending.get(userId);
  if (running) return running;
  const lookup = findOrCreate(userId).finally(() => pending.delete(userId));
  pending.set(userId, lookup);
  return lookup;
}
