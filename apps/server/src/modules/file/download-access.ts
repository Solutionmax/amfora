import bcrypt from "bcryptjs";

export interface DownloadShare {
  id: string;
  expiration: Date | null;
  views: number;
  security: { password: string | null; maxViews: number | null } | null;
}

/**
 * The shares through which a visitor may have a file. A share with a view limit asks for a view
 * that was counted: with only the address, or the password, the limit would mean nothing.
 */
export async function sharesThatAllow<T extends DownloadShare>(
  shares: T[],
  password?: string,
  admittedViews: ReadonlySet<string> = new Set(),
  now = new Date()
): Promise<T[]> {
  const allowed: T[] = [];
  for (const share of shares) {
    if (share.expiration && share.expiration <= now) continue;
    if (admittedViews.has(share.id)) {
      allowed.push(share);
      continue;
    }
    if (share.security?.maxViews != null) continue;
    const hash = share.security?.password;
    if (!hash || (password && (await bcrypt.compare(password, hash)))) allowed.push(share);
  }
  return allowed;
}
