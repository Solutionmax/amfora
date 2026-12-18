/**
 * Compares two release versions.
 *
 * Only the numeric `major.minor.patch` is compared. A prerelease suffix is treated as
 * older than the same numbers without one, so a published `1.2.0` never loses to a
 * `1.2.0-rc1` that is still sitting in the manifest.
 */
export function isNewer(latest: string, current: string): boolean {
  const parse = (v: string) => {
    const [core, ...rest] = v.trim().replace(/^v/, "").split("-");
    const parts = core.split(".").map((n) => Number.parseInt(n, 10));
    return {
      numbers: [parts[0] || 0, parts[1] || 0, parts[2] || 0],
      isPrerelease: rest.length > 0,
    };
  };

  const a = parse(latest);
  const b = parse(current);

  for (let i = 0; i < 3; i++) {
    if (a.numbers[i] !== b.numbers[i]) return a.numbers[i] > b.numbers[i];
  }

  return b.isPrerelease && !a.isPrerelease;
}

/** The numbers of a version without its prerelease suffix: 2.6.0-beta.1 is [2, 6, 0]. */
function releaseNumbers(version: string): [number, number, number] {
  const core = version.trim().replace(/^v/, "").split(/[-+]/)[0];
  const [major, minor, patch] = core.split(".").map((part) => Number.parseInt(part, 10));
  return [major || 0, minor || 0, patch || 0];
}

/**
 * Whether `version` is a lower release than `other`. A beta counts as the release it belongs
 * to: 2.6.0-beta.1 is not below 2.6.0, so an install that tested the fix is not told it lacks it.
 */
export function isBelowRelease(version: string, other: string): boolean {
  const a = releaseNumbers(version);
  const b = releaseNumbers(other);

  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }

  return false;
}

/** The prerelease tag of a version without build metadata: "beta.2" for 2.6.0-beta.2, "" for 2.6.0. */
function prereleaseOf(version: string): string {
  const match = /^[^-+]*-([^+]+)/.exec(version.trim());
  return match ? match[1] : "";
}

/** Semver order of two prerelease tags: numbers as numbers (beta.10 after beta.9), a longer tag after a shorter one. */
function comparePrerelease(a: string, b: string): number {
  const left = a.split(".");
  const right = b.split(".");

  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const [x, y] = [left[i], right[i]];
    if (x === y) continue;
    if (x === undefined) return -1;
    if (y === undefined) return 1;

    const [isNumberX, isNumberY] = [/^\d+$/.test(x), /^\d+$/.test(y)];
    if (isNumberX && isNumberY) return Number(x) - Number(y);
    if (isNumberX !== isNumberY) return isNumberX ? -1 : 1;
    return x < y ? -1 : 1;
  }

  return 0;
}

/**
 * Whether `version` is a later build than `previous`, betas included: 2.6.0-beta.2 follows
 * 2.6.0-beta.1, and 2.6.0 follows both. Unlike isNewer, which keeps the update check on releases.
 */
export function isLaterBuild(version: string, previous: string): boolean {
  if (isNewer(version, previous)) return true;
  if (isBelowRelease(version, previous) || isBelowRelease(previous, version)) return false;

  const [tag, previousTag] = [prereleaseOf(version), prereleaseOf(previous)];
  return tag !== "" && previousTag !== "" && comparePrerelease(tag, previousTag) > 0;
}
