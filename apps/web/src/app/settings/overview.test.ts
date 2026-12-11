import assert from "node:assert/strict";
import { test } from "node:test";

import { overviewLines, partSummary, type OverviewFacts } from "./overview";

const GB = 1024 ** 3;

const facts = (configs: Record<string, string>, extra: Partial<OverviewFacts> = {}): OverviewFacts => ({
  configs,
  update: null,
  withoutSecondStep: null,
  providers: null,
  ...extra,
});

test("a waiting update, missing second steps and switched off mail ask for a look", () => {
  const { look } = overviewLines(
    facts(
      { twoFactorRequired: "admins", smtpEnabled: "false" },
      { update: { available: true, current: "2.4.2", latest: "2.4.3" }, withoutSecondStep: 7 }
    )
  );

  assert.deepEqual(
    look.map((line) => [line.id, line.part]),
    [
      ["update", "general"],
      ["twoStep", "sign-in"],
      ["emailOff", "email"],
    ]
  );
  assert.deepEqual(look[0].title.params, { version: "2.4.3" });
  assert.deepEqual(look[1].sub.params, { count: 7 });
});

test("a line goes away once it is taken care of", () => {
  const { look } = overviewLines(
    facts(
      { twoFactorRequired: "all", smtpEnabled: "true" },
      { update: { available: false, current: "2.4.3", latest: "2.4.3" }, withoutSecondStep: 7 }
    )
  );
  assert.deepEqual(look, []);

  const nobodyMissing = overviewLines(
    facts({ twoFactorRequired: "off", smtpEnabled: "true" }, { withoutSecondStep: 0 })
  );
  assert.deepEqual(nobodyMissing.look, []);
});

test("good to know: secrets for visitors, the mail server and a webhook", () => {
  const { know } = overviewLines(
    facts({
      smtpEnabled: "true",
      smtpHost: "smtp.mailbox.org",
      smtpFromName: "Northfield Studio",
      smtpFromEmail: "share@example.com",
      secretsAnonymousEnabled: "true",
      secretsAnonymousPerHour: "10",
      webhookUrl: "https://hooks.example.com/amfora",
    })
  );

  assert.deepEqual(
    know.map((line) => line.id),
    ["anonymousSecrets", "emailOn", "webhook"]
  );
  assert.deepEqual(know[1].sub.params, { name: "Northfield Studio", address: "share@example.com" });
  assert.deepEqual(know[2].title.params, { host: "hooks.example.com" });
});

test("every part says how it stands in a few words", () => {
  const base = facts(
    {
      maxTotalStoragePerUser: String(50 * GB),
      maxFileSize: String(5 * GB),
      smtpEnabled: "true",
      smtpHost: "smtp.mailbox.org",
      passwordMinLength: "8",
      twoFactorRequired: "admins",
      secretsMaxDays: "30",
      secretsAnonymousEnabled: "true",
      activityRetentionDays: "90",
      webhookUrl: "https://hooks.example.com",
    },
    {
      update: { available: true, current: "2.4.2", latest: "2.4.3" },
      providers: [
        { name: "Authentik", enabled: true },
        { name: "GitHub", enabled: false },
        { name: "Google", enabled: false },
      ],
    }
  );
  const say = (part: Parameters<typeof partSummary>[0]) =>
    partSummary(part, { ...base, theme: "workbench", color: "#0079d2" });

  assert.deepEqual(say("general").value.params, { version: "2.4.2" });
  assert.deepEqual(say("general").note, { key: "summary.updateReady", params: { version: "2.4.3" } });
  assert.deepEqual(say("storage").value, { key: "summary.perPerson", params: { size: "50 GB" } });
  assert.deepEqual(say("storage").note, { key: "summary.filesUpTo", params: { size: "5 GB" } });
  assert.equal(say("email").value.key, "summary.sending");
  assert.deepEqual(say("sign-in").value, { key: "summary.password", params: { min: 8 } });
  assert.equal(say("sign-in").note?.key, "summary.twoStep.admins");
  assert.deepEqual(say("external-sign-in").value.params, { name: "Authentik", more: 0 });
  assert.deepEqual(say("external-sign-in").note?.params, { on: 1, total: 3 });
  assert.equal(say("secrets").note?.key, "summary.openToVisitors");
  assert.equal(say("activity").note?.key, "summary.oneWebhook");
  assert.equal(say("customization").value.key, "customization.v2.theme.workbench");
});

test("switched off parts say so", () => {
  const off = facts({ smtpEnabled: "false", passwordAuthEnabled: "false", authProvidersEnabled: "false" });
  const say = (part: Parameters<typeof partSummary>[0]) => partSummary(part, { ...off, theme: "stage", color: "" });

  assert.equal(say("email").value.key, "summary.off");
  assert.equal(say("sign-in").value.key, "summary.noPasswords");
  assert.equal(say("external-sign-in").value.key, "summary.off");
  assert.equal(say("storage").value.key, "summary.noLimitPerPerson");
});
