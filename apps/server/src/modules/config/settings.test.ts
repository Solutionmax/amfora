import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { createAccount, setConfig } from "../../../test-support/accounts";
import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";
import { settingError, settingInUse, settingRange } from "./settings";

const database = useTestDatabase();
let prisma: typeof import("../../shared/prisma").prisma;
let config: InstanceType<typeof import("./service").ConfigService>;
let app: FastifyInstance;
let cookies: { token: string };

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  config = new (await import("./service")).ConfigService();
  app = await routeApp();
  await createAccount("admin", { isAdmin: true });
  cookies = { token: await testSession(app, { userId: "admin", isAdmin: true }) };
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

const save = (updates: Array<{ key: string; value: string }>) =>
  app.inject({ method: "PATCH", url: "/app/configs", cookies, payload: updates });
const saveOne = (key: string, value: string) =>
  app.inject({ method: "PATCH", url: `/app/configs/${key}`, cookies, payload: { value } });
const stored = async (key: string) => (await prisma.appConfig.findUniqueOrThrow({ where: { key } })).value;

test("every number setting an installation starts with has a range that takes its own default", async () => {
  const numbers = await prisma.appConfig.findMany({ where: { type: { in: ["number", "bigint"] } } });
  assert.ok(numbers.length > 15);
  for (const { key, value, type } of numbers) {
    assert.ok(settingRange(key), `${key} has no range`);
    assert.equal(settingError(key, value, type), null, key);
    assert.equal(settingInUse(key, "abc"), value, `${key}: a broken value counts as the default`);
  }
});

test("the settings an installation starts with all pass the check", async () => {
  for (const { key, value, type } of await prisma.appConfig.findMany())
    assert.equal(settingError(key, value, type), null, key);
});

test("a wrong value is refused with the name of the setting, both ways of saving, and nothing is stored", async () => {
  const wrong: Array<[string, string[]]> = [
    ["passwordMinLength", ["", "-3", "0", "5", "65", "999999", "abc", "8.5", "1e1", " 8"]],
    ["maxLoginAttempts", ["", "0", "-1", "abc", "1001"]],
    ["loginBlockDuration", ["", "-1", "0", "59"]],
    ["maxFileSize", ["-1", "1.5", "abc", "9007199254740992"]],
    ["maxTotalStoragePerUser", ["-1", "1.5", "abc"]],
    ["trashRetentionDays", ["", "0", "3651"]],
    ["smtpPort", ["", "0", "65536", "x"]],
    ["smtpEnabled", ["", "yes"]],
    ["smtpSecure", ["", "starttls"]],
    ["activityPlace", ["", "street"]],
    ["webhookUrl", ["example.test", "ftp://example.test", "javascript:alert(1)"]],
    ["appPrimaryColor", ["red", "#12", "#0079d2;}"]],
  ];
  for (const [key, values] of wrong) {
    const old = await stored(key);
    for (const value of values) {
      for (const answer of [
        await saveOne(key, value),
        await save([
          { key: "appName", value: "Changed" },
          { key, value },
        ]),
      ]) {
        assert.equal(answer.statusCode, 400, `${key}=${JSON.stringify(value)}`);
        assert.match(answer.json().error, new RegExp(key));
      }
    }
    assert.equal(await stored(key), old, key);
  }
  assert.equal(await stored("appName"), "Amfora");
});

test("good values are saved, and an empty size limit is stored as no limit", async () => {
  for (const [key, value] of [
    ["passwordMinLength", "12"],
    ["loginBlockDuration", "90"],
    ["webhookUrl", "https://example.test/hook"],
    ["webhookUrl", ""],
    ["appPrimaryColor", ""],
    ["maxFileSize", "5368709120"],
  ]) {
    assert.equal((await saveOne(key, value)).statusCode, 200, `${key}=${value}`);
    assert.equal(await stored(key), value);
  }
  assert.equal((await saveOne("maxTotalStoragePerUser", "")).statusCode, 200);
  assert.equal(await stored("maxTotalStoragePerUser"), "0");
  assert.equal((await saveOne("doesNotExist", "1")).statusCode, 404);
});

test("a broken value from before is put right, for the server and on the Settings page", async () => {
  await setConfig("maxLoginAttempts", "");
  await setConfig("loginBlockDuration", "-1");
  await setConfig("passwordMinLength", "999999");
  await setConfig("maxTotalStoragePerUser", "1.5");
  assert.equal(await config.getValue("maxLoginAttempts"), "5");
  assert.equal(await config.getValue("loginBlockDuration"), "600");
  assert.equal(await config.getValue("passwordMinLength"), "64");
  assert.equal(await config.getValue("maxTotalStoragePerUser"), "10737418240");

  await setConfig("trashRetentionDays", "5000");
  const { trashRetentionDays } = await import("../trash/settings");
  assert.equal(await trashRetentionDays(), 3650, "what the page shows is what the server does");

  const { configs } = (await app.inject({ url: "/app/configs", cookies })).json();
  const row = configs.find((entry: { key: string }) => entry.key === "passwordMinLength");
  assert.deepEqual([row.value, row.min, row.max], ["64", 6, 64]);
  const open = (await app.inject({ url: "/app/configs/public" })).json().configs;
  assert.equal(open.find((entry: { key: string }) => entry.key === "maxTotalStoragePerUser").value, "10737418240");
});

test("no limit for one file is larger than any file, and shows as 0", async () => {
  for (const value of ["0", ""]) {
    await setConfig("maxFileSize", value);
    assert.ok(BigInt(await config.getValue("maxFileSize")) > 1024n ** 5n);
    const { configs } = (await app.inject({ url: "/app/configs", cookies })).json();
    assert.equal(configs.find((entry: { key: string }) => entry.key === "maxFileSize").value, "0");
  }
});
