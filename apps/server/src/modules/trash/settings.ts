import { prisma } from "../../shared/prisma";
import { numberInUse } from "../config/settings";

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Whole days a deleted item stays in the trash. Never below one: a broken value falls back to the default. */
export async function trashRetentionDays(): Promise<number> {
  const setting = await prisma.appConfig.findUnique({ where: { key: "trashRetentionDays" } });
  return numberInUse("trashRetentionDays", setting?.value);
}

/** Whole days an ended link stays before it is cleaned up. Zero means never. */
export async function expiredLinkRetentionDays(): Promise<number> {
  const setting = await prisma.appConfig.findUnique({ where: { key: "expiredLinkRetentionDays" } });
  return numberInUse("expiredLinkRetentionDays", setting?.value);
}
