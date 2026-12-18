import assert from "node:assert/strict";
import { test } from "node:test";

import { isBelowRelease, isLaterBuild, isNewer } from "./version";

test("a higher version wins at every position", () => {
  assert.equal(isNewer("1.2.0", "1.1.0"), true);
  assert.equal(isNewer("2.0.0", "1.9.9"), true);
  assert.equal(isNewer("1.1.1", "1.1.0"), true);
  assert.equal(isNewer("v1.2.0", "1.1.0"), true);
});

test("the same or an older version is never an update", () => {
  assert.equal(isNewer("1.1.0", "1.1.0"), false);
  assert.equal(isNewer("1.0.0", "1.1.0"), false);
  assert.equal(isNewer("1.9.0", "1.10.0"), false);
});

test("a prerelease does not replace the release it precedes", () => {
  assert.equal(isNewer("1.2.0-rc1", "1.2.0"), false);
  assert.equal(isNewer("1.2.0", "1.2.0-rc1"), true);
});

test("a release is below another only by its numbers; a beta counts as its release", () => {
  assert.equal(isBelowRelease("2.5.1", "2.5.2"), true);
  assert.equal(isBelowRelease("2.5.9", "2.6.0"), true);
  assert.equal(isBelowRelease("1.99.0", "2.0.0"), true);
  assert.equal(isBelowRelease("2.6.0", "2.6.0"), false);
  assert.equal(isBelowRelease("2.6.1", "2.6.0"), false);
  assert.equal(isBelowRelease("2.6.0-beta.1", "2.6.0"), false);
  assert.equal(isBelowRelease("2.6.0-beta.1", "2.6.1"), true);
  assert.equal(isBelowRelease("2.6.0", "2.6.0-beta.3"), false);
  assert.equal(isBelowRelease("v2.5.0", "2.6.0"), true);
  assert.equal(isBelowRelease("2.10.0", "2.9.0"), false);
});

test("a later build counts betas too: the next beta, the release after its betas", () => {
  assert.equal(isLaterBuild("2.6.0-beta.2", "2.6.0-beta.1"), true);
  assert.equal(isLaterBuild("2.6.0-beta.10", "2.6.0-beta.9"), true, "numbers as numbers");
  assert.equal(isLaterBuild("2.6.0-beta.1", "2.6.0-alpha.3"), true);
  assert.equal(isLaterBuild("2.6.0-beta.1", "2.6.0-beta"), true, "a longer tag after a shorter one");
  assert.equal(isLaterBuild("2.6.0", "2.6.0-beta.2"), true);
  assert.equal(isLaterBuild("2.6.0-beta.1", "2.5.2"), true);
  assert.equal(isLaterBuild("2.6.1", "2.6.0"), true);

  assert.equal(isLaterBuild("2.6.0-beta.1", "2.6.0-beta.2"), false, "a step back");
  assert.equal(isLaterBuild("2.6.0-beta.2", "2.6.0-beta.2"), false);
  assert.equal(isLaterBuild("2.6.0-beta.2", "2.6.0"), false);
  assert.equal(isLaterBuild("2.6.0-beta.3", "2.6.1-beta.1"), false);
  assert.equal(isLaterBuild("2.6.0", "2.6.0"), false);
});
