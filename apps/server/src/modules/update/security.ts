import { isBelowRelease } from "./version";

/**
 * The optional "security" block of a signed release manifest: which version closes the issue,
 * how urgent installing it is, and what to tell the administrator.
 *
 *   {
 *     "level": "required",            required (red, cannot be hidden) or recommended (amber)
 *     "fixed_in": "2.6.1",            the first version without the issue
 *     "summary": "One line about the issue.",
 *     "advisories": [{ "id": "CVE-2026-12345", "severity": "critical", "summary": "One line." }]
 *   }
 *
 * It is signed with the rest of the manifest and still read as input: a block that is not
 * exactly this shape is dropped as a whole, and the release then reads as an ordinary one.
 * Nothing in here throws. Keys this version does not know are left out, so a later release
 * can add one without older installations losing the block.
 *
 * infra/sign-release.js applies the same rules when it signs, so a block that installations
 * would ignore is refused before it is published; a test keeps the two in step.
 */

export const SECURITY_LEVELS = ["required", "recommended"] as const;
export type SecurityLevel = (typeof SECURITY_LEVELS)[number];

/** Worst first: the order decides which one a release is named after. */
export const SEVERITIES = ["critical", "high", "medium", "low"] as const;
export type Severity = (typeof SEVERITIES)[number];

export interface Advisory {
  id: string;
  severity: Severity;
  summary: string;
}

export interface ReleaseSecurity {
  level: SecurityLevel;
  fixed_in: string;
  summary: string;
  advisories: Advisory[];
}

const MAX_ADVISORIES = 20;
const MAX_VERSION = 32;
const MAX_SUMMARY = 300;
const MAX_ADVISORY_SUMMARY = 400;
const MAX_ID = 64;

const VERSION = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.]+)?$/;
const ADVISORY_ID = new RegExp(`^[A-Za-z0-9][A-Za-z0-9._:-]{0,${MAX_ID - 1}}$`);
/** Control characters and invisible format characters (direction overrides, zero width). */
const HIDDEN = /[\p{Cc}\p{Cf}]/u;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function isVersion(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_VERSION && VERSION.test(value);
}

/** One line of readable text: not blank, not longer than `max`, nothing that reads differently from what it says. */
function isText(value: unknown, max: number): value is string {
  return (
    typeof value === "string" &&
    value.trim() !== "" &&
    [...value].length <= max &&
    !HIDDEN.test(value) &&
    !LONE_SURROGATE.test(value)
  );
}

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (list as readonly string[]).includes(value);

function advisoryProblems(advisory: unknown): string[] {
  if (!isObject(advisory)) return ["must be an object."];

  const problems: string[] = [];
  if (typeof advisory.id !== "string" || !ADVISORY_ID.test(advisory.id)) {
    problems.push(`id must be an identifier such as CVE-2026-12345, at most ${MAX_ID} characters.`);
  }
  if (!isOneOf(SEVERITIES, advisory.severity)) {
    problems.push(`severity must be one of: ${SEVERITIES.join(", ")}.`);
  }
  if (!isText(advisory.summary, MAX_ADVISORY_SUMMARY)) {
    problems.push(`summary must be one line of text, at most ${MAX_ADVISORY_SUMMARY} characters.`);
  }
  return problems;
}

/**
 * Everything that is wrong with a block, in words for whoever is signing it. An empty list
 * means an installation accepts it. `releaseVersion` is the version the manifest offers: a fix
 * cannot lie beyond it.
 */
export function securityProblems(block: unknown, releaseVersion?: string): string[] {
  if (!isObject(block)) return ["security must be an object."];

  const problems: string[] = [];

  if (!isOneOf(SECURITY_LEVELS, block.level)) {
    problems.push(`level must be one of: ${SECURITY_LEVELS.join(", ")}.`);
  }

  if (!isVersion(block.fixed_in)) {
    problems.push("fixed_in must be a version such as 2.6.1.");
  } else if (releaseVersion !== undefined && isBelowRelease(releaseVersion, block.fixed_in)) {
    problems.push(`fixed_in (${block.fixed_in}) is higher than the release itself (${releaseVersion}).`);
  }

  if (!isText(block.summary, MAX_SUMMARY)) {
    problems.push(`summary must be one line of text, at most ${MAX_SUMMARY} characters.`);
  }

  const { advisories } = block;
  if (!Array.isArray(advisories) || advisories.length === 0 || advisories.length > MAX_ADVISORIES) {
    problems.push(`advisories must be a list of 1 to ${MAX_ADVISORIES} entries.`);
    return problems;
  }

  advisories.forEach((advisory, index) => {
    for (const problem of advisoryProblems(advisory)) problems.push(`advisories[${index}]: ${problem}`);
  });

  return problems;
}

/** The block in its known shape, or null when it is absent or anything about it is off. */
export function parseSecurity(block: unknown, releaseVersion?: string): ReleaseSecurity | null {
  if (block === undefined || block === null) return null;
  if (!isObject(block) || securityProblems(block, releaseVersion).length > 0) return null;

  const advisories = block.advisories as Array<Record<string, string>>;

  return {
    level: block.level as SecurityLevel,
    fixed_in: block.fixed_in as string,
    summary: (block.summary as string).trim(),
    advisories: advisories.map((advisory) => ({
      id: advisory.id,
      severity: advisory.severity as Severity,
      summary: advisory.summary.trim(),
    })),
  };
}

/** The worst severity among the advisories of a parsed block. */
export function highestSeverity(security: Pick<ReleaseSecurity, "advisories">): Severity {
  const found = new Set(security.advisories.map((advisory) => advisory.severity));
  return SEVERITIES.find((severity) => found.has(severity)) ?? "low";
}
