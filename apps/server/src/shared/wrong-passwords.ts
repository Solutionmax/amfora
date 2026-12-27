import { sharePasswordRateLimit } from "../config/rate-limit.config";

const WINDOW_MS = 60_000;
/** Far more visitors than get a password wrong in one minute; keeps the memory of this list small. */
const MAX_KEYS = 10_000;

const tries = new Map<string, { count: number; until: number }>();

function dropOld(now: number) {
  for (const [key, entry] of tries) if (entry.until <= now) tries.delete(key);
  const oldest = tries.keys().next().value;
  if (tries.size >= MAX_KEYS && oldest !== undefined) tries.delete(oldest);
}

/**
 * Counts wrong share passwords on addresses that a page calls once per file. A limit on all
 * requests would stop somebody who downloads a folder of fifty files with the right password.
 * Kept in memory, like the limits per route.
 */
export function countWrongPassword(key: string, now = Date.now()): void {
  const known = tries.get(key);
  if (known && known.until > now) {
    tries.set(key, { ...known, count: known.count + 1 });
    return;
  }
  if (tries.size >= MAX_KEYS) dropOld(now);
  tries.set(key, { count: 1, until: now + WINDOW_MS });
}

export function wrongPasswords(key: string, now = Date.now()): number {
  const known = tries.get(key);
  return known && known.until > now ? known.count : 0;
}

export const maxWrongPasswords = sharePasswordRateLimit.rateLimit.max;
