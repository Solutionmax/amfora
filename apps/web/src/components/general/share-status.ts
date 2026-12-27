export type LinkStatus = "neverExpires" | "active" | "expired" | "usedUp" | "inactive";

export interface ViewLimited {
  views?: number;
  security?: { maxViews: number | null } | null;
}

/** All views of the limit are taken: no new visitor gets in, whatever the end date says. */
export function isUsedUp({ views = 0, security }: ViewLimited): boolean {
  return security?.maxViews != null && views >= security.maxViews;
}

/** No end date = never expires; past end date = expired; all views taken = used up. */
export function linkStatus({
  expiration,
  isActive = true,
  ...limit
}: {
  expiration?: string | Date | null;
  isActive?: boolean;
} & ViewLimited): LinkStatus {
  if (!isActive) return "inactive";
  if (expiration && new Date(expiration).getTime() < Date.now()) return "expired";
  if (isUsedUp(limit)) return "usedUp";
  return expiration ? "active" : "neverExpires";
}
