import assert from "node:assert/strict";
import { test } from "node:test";

import {
  blocksForPart,
  isFieldHidden,
  minutesToSeconds,
  partById,
  partKeys,
  PARTS,
  secondsToMinutes,
  type PartId,
} from "./constants";

const part = (id: PartId) => partById(id)!;

const SECURITY_KEYS = [
  "maxLoginAttempts",
  "loginBlockDuration",
  "passwordMinLength",
  "passwordResetTokenExpiration",
  "passwordAuthEnabled",
  "twoFactorRequired",
  "secretsMaxDays",
  "secretsMaxOpens",
  "secretsAnonymousEnabled",
  "activityRetentionDays",
  "activityPlace",
  "webhookUrl",
  "webhookSecret",
];

test("the old Security tab is split over Sign in, Secrets and Activity", () => {
  assert.deepEqual(
    blocksForPart(part("sign-in"), SECURITY_KEYS).map((block) => block.id),
    ["passwords", "twoStep", "wrongPasswords"]
  );
  assert.deepEqual(blocksForPart(part("sign-in"), SECURITY_KEYS)[0].rows, [
    "passwordAuthEnabled",
    ["passwordMinLength", "passwordResetTokenExpiration"],
  ]);
  assert.deepEqual(
    blocksForPart(part("secrets"), SECURITY_KEYS).map((block) => block.id),
    ["secrets", "anonymousSecrets"]
  );
  assert.deepEqual(blocksForPart(part("activity"), SECURITY_KEYS), [
    { id: "activity", rows: [["activityRetentionDays", "activityPlace"]] },
    { id: "webhooks", rows: ["webhookUrl", "webhookSecret"] },
  ]);
});

test("a pair with one missing key becomes a single row, empty blocks go", () => {
  const blocks = blocksForPart(part("email"), ["smtpEnabled", "smtpHost"]);

  assert.deepEqual(blocks, [{ id: "outgoing", rows: ["smtpEnabled", "smtpHost"] }]);
});

test("a key no part places shows on the first part of its group, never on the others", () => {
  const keys = [...SECURITY_KEYS, "somethingNew"];

  assert.deepEqual(blocksForPart(part("sign-in"), keys).at(-1), { id: "more", rows: ["somethingNew"] });
  assert.equal(
    blocksForPart(part("secrets"), keys).some((block) => block.id === "more"),
    false
  );
});

test("name, logo, theme and other brand keys are left to Customization, server keys are never fields", () => {
  const blocks = blocksForPart(part("general"), [
    "hideVersion",
    "appName",
    "appLogo",
    "appPublicTheme",
    "appMailFooter",
    "serverUrl",
    "firstUserAccess",
    "showHomePage",
  ]);

  assert.deepEqual(blocks, [{ id: "footer", rows: ["hideVersion"] }]);
  assert.ok(isFieldHidden("appMailFooter"));
  assert.ok(!isFieldHidden("smtpHost"));
});

test("every setting of the old tabs still has a place", () => {
  const placed = new Set(PARTS.flatMap(partKeys));
  const old = [
    "hideVersion",
    "passwordAuthEnabled",
    "twoFactorRequired",
    "passwordMinLength",
    "passwordResetTokenExpiration",
    "maxLoginAttempts",
    "loginBlockDuration",
    "secretsAnonymousEnabled",
    "secretsAnonymousMaxDays",
    "secretsAnonymousMaxOpens",
    "secretsAnonymousMaxLength",
    "secretsAnonymousPerHour",
    "secretsMaxDays",
    "secretsMaxOpens",
    "activityRetentionDays",
    "activityPlace",
    "webhookUrl",
    "webhookSecret",
    "webhookFilesReceived",
    "webhookShareDownloaded",
    "webhookSecretOpened",
    "maxFileSize",
    "maxTotalStoragePerUser",
    "shareDefaultExpiryDays",
    "shareMaxExpiryDays",
    "trashRetentionDays",
    "expiredLinkRetentionDays",
    "smtpEnabled",
    "smtpHost",
    "smtpPort",
    "smtpSecure",
    "smtpUser",
    "smtpPass",
    "smtpFromName",
    "smtpFromEmail",
    "smtpNoAuth",
    "smtpTrustSelfSigned",
    "notifyDownloadEnabled",
    "notifyExpiryEnabled",
    "notifySecretOpenedEnabled",
  ];

  assert.deepEqual(
    old.filter((key) => !placed.has(key)),
    []
  );
});

test("seconds show as minutes and are stored as whole seconds again", () => {
  assert.equal(secondsToMinutes("3600"), "60");
  assert.equal(secondsToMinutes("600"), "10");
  assert.equal(secondsToMinutes("90"), "1.5");
  assert.equal(secondsToMinutes(""), "");
  assert.equal(minutesToSeconds("60"), "3600");
  assert.equal(minutesToSeconds("1.5"), "90");
  assert.equal(minutesToSeconds(""), "");
  assert.equal(minutesToSeconds(secondsToMinutes("1000")), "1000");
});
