/**
 * Whether a file may be streamed by the public, unauthenticated embed endpoint.
 *
 * Embedding exposes the file to anyone who knows its id, so it may only ever cover files
 * that are already reachable by anyone holding a share link: part of a share with no
 * password, not past its expiry date, and without a view limit, because nobody counts who
 * looks at an embed. A file that was never shared, or that sits behind a password, must stay
 * unreachable here.
 */
export interface EmbeddableShare {
  groupId?: string | null;
  createdAt?: Date;
  expiration: Date | null;
  views: number;
  security: { password: string | null; maxViews: number | null } | null;
}

/** Whether this one share lets anybody have its files right now. */
function isOpenShare(share: EmbeddableShare, now: Date): boolean {
  // The embed endpoint knows nobody, so a share limited to a group is never embedded.
  if (share.groupId) return false;
  if (share.security?.password) return false;
  if (share.expiration && share.expiration < now) return false;
  if (share.security?.maxViews != null) return false;
  return true;
}

export function isPubliclyEmbeddable(shares: EmbeddableShare[], now: Date = new Date()): boolean {
  return shares.some((share) => isOpenShare(share, now));
}

/**
 * How long the file stays embeddable, for the page around it: the open share that lasts
 * longest. `expiresAt` is null when one of them never ends. Null when no share is open.
 */
export function embedLifetime(
  shares: EmbeddableShare[],
  now: Date = new Date()
): { sharedAt: Date | null; expiresAt: Date | null } | null {
  const open = shares.filter((share) => isOpenShare(share, now));
  if (open.length === 0) return null;
  const endless = open.find((share) => !share.expiration);
  const last = endless ?? open.reduce((a, b) => (a.expiration! >= b.expiration! ? a : b));
  return { sharedAt: last.createdAt ?? null, expiresAt: last.expiration };
}

/** Long enough for a busy page, short enough that a file that is no longer shared is soon gone everywhere. */
const EMBED_CACHE_SECONDS = 5 * 60;

/** How long a browser or a proxy may keep an embedded file: never past the end of the share. */
export function embedCacheSeconds(shares: EmbeddableShare[], now: Date = new Date()): number {
  const expiresAt = embedLifetime(shares, now)?.expiresAt;
  if (!expiresAt) return EMBED_CACHE_SECONDS;
  return Math.min(EMBED_CACHE_SECONDS, Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000)));
}
