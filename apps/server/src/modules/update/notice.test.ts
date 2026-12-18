import assert from "node:assert/strict";
import { test } from "node:test";

import { checkDismissId, cornerNotices, dismissId, securityNotice, updateState } from "./notice";
import { ReleaseSecurity } from "./security";

const security = (level: "required" | "recommended", fixed_in: string): ReleaseSecurity => ({
  level,
  fixed_in,
  summary: "A share that had ended could still list its file names.",
  advisories: [
    { id: "CVE-2026-1", severity: "medium", summary: "One." },
    { id: "CVE-2026-2", severity: "critical", summary: "Two." },
  ],
});

const release = (version: string, block: ReleaseSecurity | null = null) => ({ version, security: block });

test("not behind is no level at all", () => {
  assert.equal(updateState(release("2.6.0"), "2.6.0"), null);
  assert.equal(updateState(release("2.5.2"), "2.6.0"), null, "an older manifest");
  assert.equal(updateState(release("2.6.0", security("required", "2.6.0")), "2.6.0"), null);
  assert.equal(updateState(null, "2.6.0"), null, "no manifest");
  assert.equal(updateState(release("2.6.0"), null), null, "running version unknown");
});

test("a newer release without a block is available", () => {
  assert.deepEqual(updateState(release("2.6.0"), "2.5.2"), { level: "available", version: "2.6.0", security: null });
});

test("below fixed_in an install gets the level of the block", () => {
  const required = security("required", "2.5.2");
  assert.deepEqual(updateState(release("2.5.2", required), "2.5.1"), {
    level: "required",
    version: "2.5.2",
    security: required,
  });
  assert.equal(updateState(release("2.5.3", security("recommended", "2.5.3")), "2.5.2")?.level, "recommended");
  assert.equal(updateState(release("2.5.2", required), "2.4.0")?.level, "required", "several releases behind");
});

test("at or past fixed_in the same manifest is an ordinary update", () => {
  // 2.6.1 carries the block of 2.6.0 forward: whoever is on 2.6.0 already has the fix.
  const carried = release("2.6.1", security("required", "2.6.0"));
  assert.equal(updateState(carried, "2.5.2")?.level, "required");
  assert.deepEqual(updateState(carried, "2.6.0"), { level: "available", version: "2.6.1", security: null });
});

test("a beta counts as its release against fixed_in", () => {
  const fixedIn260 = release("2.6.0", security("required", "2.6.0"));
  // The beta of 2.6.0 already has what 2.6.0 fixes: told about 2.6.0, but not in red.
  assert.equal(updateState(fixedIn260, "2.6.0-beta.1")?.level, "available");
  assert.equal(updateState(release("2.6.1", security("required", "2.6.1")), "2.6.0-beta.1")?.level, "required");
  assert.equal(updateState(release("2.6.0", security("recommended", "2.6.0-beta.2")), "2.5.2")?.level, "recommended");
  assert.equal(
    updateState(release("2.6.0", security("recommended", "2.6.0-beta.2")), "2.6.0-beta.1")?.level,
    "available"
  );
});

test("the dismiss id holds level and version, and a required update has none", () => {
  assert.equal(dismissId("recommended", "2.5.3"), "update.recommended.2.5.3");
  assert.equal(dismissId("available", "2.6.0"), "update.available.2.6.0");
  assert.equal(dismissId("updated", "2.6.0-beta.1"), "update.updated.2.6.0-beta.1");
  assert.equal(dismissId("available", "2.6.0+Build 7"), "update.available.2.6.0-build-7");
  assert.equal(dismissId("required", "2.5.2"), null);
  assert.notEqual(dismissId("available", "2.6.0"), dismissId("available", "2.6.1"), "a newer release shows again");
  assert.notEqual(dismissId("available", "2.6.0"), dismissId("recommended", "2.6.0"), "a release turning urgent");
});

test("only ids of notices that can be hidden are taken", () => {
  assert.equal(checkDismissId("update.recommended.2.5.3"), "ok");
  assert.equal(checkDismissId("update.available.2.6.0"), "ok");
  assert.equal(checkDismissId("update.updated.2.6.0-beta.1"), "ok");
  assert.equal(checkDismissId("update.required.2.5.2"), "required");
  for (const id of [
    "",
    "update",
    "update.available.",
    "update.critical.2.6.0",
    "note.available.2.6.0",
    "update.available.2.6.0/x",
  ]) {
    assert.equal(checkDismissId(id), "invalid", id);
  }
  assert.equal(checkDismissId(`update.available.${"9".repeat(41)}`), "invalid");
});

test("the corner lists what can be closed first and the update nearest the corner", () => {
  const updated = { version: "2.5.1", previous: "2.5.0", at: new Date("2026-12-17T21:40:00Z") };
  const update = { level: "required" as const, version: "2.5.2" };

  assert.deepEqual(cornerNotices({ update, updated, dismissed: new Set() }), [
    { level: "updated", version: "2.5.1", dismissId: "update.updated.2.5.1" },
    { level: "required", version: "2.5.2", dismissId: null },
  ]);
  assert.deepEqual(cornerNotices({ update: null, updated: null, dismissed: new Set() }), []);
});

test("what an administrator closed stays away, except a required update", () => {
  const updated = { version: "2.5.1", previous: null, at: new Date() };
  const closedAll = new Set(["update.updated.2.5.1", "update.required.2.5.2", "update.available.2.6.0"]);

  assert.deepEqual(
    cornerNotices({ update: { level: "required", version: "2.5.2" }, updated, dismissed: closedAll }).map(
      (n) => n.level
    ),
    ["required"]
  );
  assert.deepEqual(
    cornerNotices({ update: { level: "available", version: "2.6.0" }, updated, dismissed: closedAll }),
    []
  );
  assert.deepEqual(
    cornerNotices({ update: { level: "available", version: "2.6.1" }, updated: null, dismissed: closedAll }).map(
      (n) => n.version
    ),
    ["2.6.1"],
    "the next release shows again"
  );
});

test("the security notice names the worst severity", () => {
  assert.equal(securityNotice(null), null);
  assert.deepEqual(securityNotice(security("recommended", "2.5.3")), {
    level: "recommended",
    fixedIn: "2.5.3",
    summary: "A share that had ended could still list its file names.",
    severity: "critical",
    advisories: security("recommended", "2.5.3").advisories,
  });
});
