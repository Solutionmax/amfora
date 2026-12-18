import type { ReleaseManifest } from "./manifest";
import { highestSeverity, ReleaseSecurity, Severity } from "./security";
import { isBelowRelease, isNewer } from "./version";

/**
 * How loudly this installation is told about the release it is behind on, and which notices
 * an administrator sees in the corner of the app. One answer for the corner, the notice in the
 * menu and Settings, so they can never disagree. The same levels as the update banner of Pharos:
 *
 *   required     the manifest names a security fix this install does not have yet, and says
 *                installing it cannot wait (red, cannot be hidden)
 *   recommended  the same, less urgent (amber)
 *   available    something newer exists, nothing more (blue)
 *
 * and one of Amfora's own:
 *
 *   updated      this installation moved to a newer version in the last days (green)
 *
 * A security block is about the version that closes the issue (fixed_in), not about the newest
 * release: a later ordinary release carries the block forward, and an install still below
 * fixed_in keeps its level until it has moved past it.
 */

export type UpdateLevel = "required" | "recommended" | "available";
export type NoticeLevel = UpdateLevel | "updated";

/** How long the green "Updated" notice is offered after the first start on a new version. */
export const UPDATED_NOTICE_DAYS = 7;

export interface UpdateState {
  level: UpdateLevel;
  version: string;
  security: ReleaseSecurity | null;
}

/** The last update of this installation, while it is recent. */
export interface RecentUpdate {
  version: string;
  /** Null when the version before is not known (the update came from a version before 2.6.0). */
  previous: string | null;
  at: Date;
}

export interface CornerNotice {
  level: NoticeLevel;
  version: string;
  /** What hides it for one administrator; null for a required update, which cannot be hidden. */
  dismissId: string | null;
}

/** Shapes the ids take: "update.recommended.2.6.1". The version part is the slug of dismissId(). */
const DISMISS_ID = /^update\.(required|recommended|available|updated)\.([a-z0-9][a-z0-9.-]{0,39})$/;
const MAX_SLUG = 40;

/**
 * Where this installation stands against the newest signed release, or null when it is not
 * behind. `current` null means the running version is unknown, which disables the comparison.
 */
export function updateState(
  manifest: Pick<ReleaseManifest, "version" | "security"> | null,
  current: string | null
): UpdateState | null {
  if (!manifest || !current || !isNewer(manifest.version, current)) return null;

  const security = manifest.security && isBelowRelease(current, manifest.security.fixed_in) ? manifest.security : null;

  return { level: security?.level ?? "available", version: manifest.version, security };
}

/**
 * Level and version in one id, kept per administrator. A newer release, or the same release
 * turning into a security one, is another id and so shows again. A required update has none.
 */
export function dismissId(level: NoticeLevel, version: string): string | null {
  if (level === "required") return null;

  const slug = version
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "-")
    .slice(0, MAX_SLUG)
    .replace(/^[.-]+|[.-]+$/g, "");

  return `update.${level}.${slug || "unknown"}`;
}

/** Whether an id sent to be hidden may be stored: the right shape, and never a required update. */
export function checkDismissId(id: string): "ok" | "required" | "invalid" {
  const match = DISMISS_ID.exec(id);
  if (!match) return "invalid";
  return match[1] === "required" ? "required" : "ok";
}

/**
 * The notices for one administrator, top first: what can be closed above, the update itself
 * nearest the corner. At most one update level plus the green one.
 */
export function cornerNotices(input: {
  update: Pick<UpdateState, "level" | "version"> | null;
  updated: RecentUpdate | null;
  dismissed: ReadonlySet<string>;
}): CornerNotice[] {
  const candidates: CornerNotice[] = [];

  if (input.updated) {
    const version = input.updated.version;
    candidates.push({ level: "updated", version, dismissId: dismissId("updated", version) });
  }
  if (input.update) {
    const { level, version } = input.update;
    candidates.push({ level, version, dismissId: dismissId(level, version) });
  }

  return candidates.filter((notice) => notice.dismissId === null || !input.dismissed.has(notice.dismissId));
}

/** What the corner shows about the security block, in the shape of the API. */
export interface SecurityNotice {
  level: ReleaseSecurity["level"];
  fixedIn: string;
  summary: string;
  severity: Severity;
  advisories: ReleaseSecurity["advisories"];
}

export function securityNotice(security: ReleaseSecurity | null): SecurityNotice | null {
  if (!security) return null;

  return {
    level: security.level,
    fixedIn: security.fixed_in,
    summary: security.summary,
    severity: highestSeverity(security),
    advisories: security.advisories,
  };
}
