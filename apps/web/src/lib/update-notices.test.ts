import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createTranslator } from "next-intl";

import type { CornerNotice, UpdateStatus } from "@/http/endpoints/update";
import { cornerNoticesFor, isSettingsGeneral, MAX_CORNER_NOTICES, menuLevel, updatedWhen } from "./update-notices";

const notice = (level: CornerNotice["level"], version = "2.6.1"): CornerNotice => ({
  level,
  version,
  dismissId: level === "required" ? null : `update.${level}.${version}`,
});

function status(notices: CornerNotice[], overrides: Partial<UpdateStatus> = {}): UpdateStatus {
  return {
    currentVersion: "2.6.0",
    latestVersion: "2.6.1",
    notes: "",
    releasedAt: "",
    updateAvailable: true,
    checkedAt: null,
    checkError: null,
    canApply: true,
    applying: false,
    checkEnabled: true,
    level: "available",
    security: null,
    updated: null,
    notices,
    ...overrides,
  };
}

const levels = (list: CornerNotice[]) => list.map((item) => item.level);
const show = (notices: CornerNotice[], pathname = "/dashboard", overrides: Partial<UpdateStatus> = {}) =>
  cornerNoticesFor({ status: status(notices, overrides), pathname, isAdmin: true });

test("what can be closed sits on top, the most urgent nearest the corner", () => {
  assert.deepEqual(levels(show([notice("required"), notice("updated", "2.6.0")])), ["updated", "required"]);
  assert.deepEqual(levels(show([notice("recommended"), notice("updated", "2.6.0")])), ["updated", "recommended"]);
  assert.deepEqual(levels(show([notice("updated", "2.6.0"), notice("available")])), ["updated", "available"]);
});

test("never more than two at once, and the most urgent stay", () => {
  const many = [notice("updated", "2.6.0"), notice("available"), notice("recommended"), notice("required")];
  assert.equal(MAX_CORNER_NOTICES, 2);
  assert.deepEqual(levels(show(many)), ["recommended", "required"]);
});

test("never on Settings, General: the Version block says it all there", () => {
  const both = [notice("updated", "2.6.0"), notice("required")];
  assert.deepEqual(show(both, "/settings/general"), []);
  assert.deepEqual(show(both, "/settings/general/"), []);
  assert.equal(show(both, "/settings").length, 2, "the settings overview still shows them");
  assert.equal(show(both, "/settings/storage").length, 2);
  assert.equal(isSettingsGeneral("/settings/generally"), false);
});

test("only administrators, and only once the status is known", () => {
  const both = [notice("updated", "2.6.0"), notice("required")];
  assert.deepEqual(cornerNoticesFor({ status: status(both), pathname: "/dashboard", isAdmin: false }), []);
  assert.deepEqual(cornerNoticesFor({ status: null, pathname: "/dashboard", isAdmin: true }), []);
});

test("while an update installs, only the green notice may stay", () => {
  assert.deepEqual(levels(show([notice("updated", "2.6.0"), notice("required")], "/files", { applying: true })), [
    "updated",
  ]);
});

test("a server without notices shows none", () => {
  const old: UpdateStatus = { ...status([]), notices: undefined };
  assert.deepEqual(cornerNoticesFor({ status: old, pathname: "/dashboard", isAdmin: true }), []);
});

test("the menu notice follows the level, also after the corner notice was closed", () => {
  assert.equal(menuLevel(status([], { level: "required" })), "required");
  assert.equal(menuLevel(status([], { level: "recommended" })), "recommended");
  assert.equal(menuLevel(status([], { level: "available" })), "available");
  assert.equal(menuLevel(status([], { updateAvailable: false, level: "none" })), null);
  assert.equal(menuLevel(status([], { applying: true, level: "required" })), null);
  assert.equal(menuLevel(null), null);
  const old: UpdateStatus = { ...status([]), level: undefined };
  assert.equal(menuLevel(old), "available", "a server without levels");
});

test("an update is told as today or yesterday with a time, older ones by date", () => {
  const now = new Date(2026, 11, 18, 9, 30);
  assert.deepEqual(updatedWhen(new Date(2026, 11, 18, 0, 5), now), { days: 0 });
  assert.deepEqual(updatedWhen(new Date(2026, 11, 17, 21, 40), now), { days: 1 });
  assert.deepEqual(updatedWhen(new Date(2026, 11, 17, 0, 1), now), { days: 1 });
  assert.equal(updatedWhen(new Date(2026, 11, 16, 23, 59), now), null);
});

const MESSAGES_DIR = join(process.cwd(), "messages");
const locales = readdirSync(MESSAGES_DIR).filter((file) => file.endsWith(".json"));

test("every language names every severity and level of the corner", () => {
  assert.equal(locales.length, 8);
  for (const file of locales) {
    const messages = JSON.parse(readFileSync(join(MESSAGES_DIR, file), "utf8"));
    const t = createTranslator({ locale: file.replace(".json", ""), messages, namespace: "updates.corner" });
    const titles = ["critical", "high", "medium", "low"].map((severity) =>
      t("titleSecurity", { version: "2.6.1", severity })
    );

    assert.equal(new Set(titles).size, 4, `${file}: each severity reads differently`);
    for (const title of titles) assert.match(title, /^Amfora 2\.6\.1 /, file);
    for (const level of ["required", "recommended", "available", "updated"]) {
      assert.ok(t(`kicker.${level}`).length > 0, `${file}: kicker.${level}`);
    }
    assert.match(t("updatedAt", { day: "DAY", time: "21:40" }), /DAY.*21:40/, file);
  }
});

test("the new texts use plain words: no dash between words", () => {
  for (const file of locales) {
    const messages = JSON.parse(readFileSync(join(MESSAGES_DIR, file), "utf8"));
    const texts = [
      ...Object.values(messages.updates.corner as Record<string, unknown>).flatMap((value) =>
        typeof value === "string" ? [value] : Object.values(value as Record<string, string>)
      ),
      messages.navbar.updateSecurity,
      messages.navbar.updateRecommended,
    ];
    for (const text of texts) assert.doesNotMatch(text, /\s[-\u2013\u2014]\s|\u2013|\u2014/, `${file}: ${text}`);
  }
});
