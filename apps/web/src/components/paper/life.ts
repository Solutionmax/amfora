/** How much of a lifetime is left, from 1 (just made) down to 0 (ended). 1 when it never ends. */
export function lifeFraction(
  from: Date | string,
  until: Date | string | null | undefined,
  now: Date = new Date()
): number {
  if (!until) return 1;
  const start = new Date(from).getTime();
  const end = new Date(until).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.min(1, Math.max(0, (end - now.getTime()) / (end - start)));
}
