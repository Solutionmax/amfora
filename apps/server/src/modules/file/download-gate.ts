import type { FastifyRequest } from "fastify";

import { env } from "../../env";
import { countWrongPassword, maxWrongPasswords, wrongPasswords } from "../../shared/wrong-passwords";
import { GROUP_DOWNLOAD_SECONDS } from "../group/access";
import { sharesThatAllow, type DownloadShare } from "./download-access";
import { hasOpenedShare } from "./share-download-grant";

export const TOO_MANY_PASSWORDS = "Too many wrong passwords. Please try again in a minute.";

/**
 * The one check of the download addresses: which of the shares let this visitor have the file.
 * `isLimited` is set after too many wrong passwords, whatever the last one was: saying "wrong"
 * or "right" then would let somebody go on guessing.
 */
export async function passDownloadGate<T extends DownloadShare>(
  request: Pick<FastifyRequest, "cookies" | "ip">,
  shares: T[],
  password?: string
): Promise<{ opened: T[]; admitted: Set<string>; isLimited: boolean }> {
  const admitted = new Set<string>();
  for (const share of shares) if (await hasOpenedShare(request, share)) admitted.add(share.id);

  const open = await sharesThatAllow(shares, undefined, admitted);
  if (open.length > 0 || !password) return { opened: open, admitted, isLimited: false };

  const key = `${request.ip} ${shares
    .map((share) => share.id)
    .sort()
    .join(" ")}`;
  if (wrongPasswords(key) >= maxWrongPasswords) return { opened: [], admitted, isLimited: true };
  const opened = await sharesThatAllow(shares, password, admitted);
  if (opened.length === 0 && shares.some((share) => share.security?.password)) countWrongPassword(key);
  // Many guesses sent at once all pass the first check; this one stops the rest of them.
  const isLimited = wrongPasswords(key) > maxWrongPasswords;
  return { opened: isLimited ? [] : opened, admitted, isLimited };
}

/**
 * How long a download address from storage may live. It cannot be taken back, so it never
 * outlives the shares it was given through, and is short for a file only a group may have.
 */
export function downloadSeconds(
  shares: Array<{ groupId?: string | null }>,
  opened: Array<{ expiration: Date | null }>,
  now = Date.now()
): number {
  const full = parseInt(env.PRESIGNED_URL_EXPIRATION);
  const isGroupOnly = shares.length > 0 && shares.every((share) => share.groupId);
  const ends = opened.map((share) => (share.expiration ? (share.expiration.getTime() - now) / 1000 : Infinity));
  const left = ends.length > 0 ? Math.max(1, Math.floor(Math.max(...ends))) : Infinity;
  return Math.min(full, isGroupOnly ? GROUP_DOWNLOAD_SECONDS : full, left);
}
