import { createHash } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

import { isSecureSite } from "../../env";
import { signCapability, verifyCapability } from "../../shared/capability";
import { prisma } from "../../shared/prisma";
import type { DownloadShare } from "./download-access";

export function shareGrantSubject(share: DownloadShare): string {
  return createHash("sha256")
    .update(
      JSON.stringify([share.id, share.expiration?.toISOString(), share.security?.password, share.security?.maxViews])
    )
    .digest("hex");
}

export const shareAccessCookie = (shareId: string) => `share-access-${shareId}`;

/** Whether this browser opened the share a short while ago, so its view is counted already. */
export async function hasOpenedShare(request: Pick<FastifyRequest, "cookies">, share: DownloadShare): Promise<boolean> {
  return verifyCapability(request.cookies[shareAccessCookie(share.id)], "share-download", shareGrantSubject(share));
}

const VISIT_SECONDS = 15 * 60;
/**
 * With a view limit the cookie is the only way to the files, and a visit that ran out would cost
 * a second view, so a page that stays open for a working day keeps working.
 */
const LIMITED_VISIT_SECONDS = 12 * 60 * 60;

export async function grantShareDownload(request: FastifyRequest, reply: FastifyReply, shareId: string) {
  const share = await prisma.share.findUnique({ where: { id: shareId }, include: { security: true } });
  if (!share) return;
  // Not renewed by a reload: one view would last for ever.
  if (share.security?.maxViews != null && (await hasOpenedShare(request, share))) return;
  const visit = share.security?.maxViews != null ? LIMITED_VISIT_SECONDS : VISIT_SECONDS;
  const left = share.expiration ? Math.floor((share.expiration.getTime() - Date.now()) / 1000) : visit;
  const seconds = Math.min(visit, left);
  if (seconds <= 0) return;
  reply.setCookie(
    shareAccessCookie(share.id),
    await signCapability("share-download", shareGrantSubject(share), seconds),
    {
      httpOnly: true,
      secure: isSecureSite(),
      sameSite: "strict",
      path: "/",
      maxAge: seconds,
    }
  );
}
