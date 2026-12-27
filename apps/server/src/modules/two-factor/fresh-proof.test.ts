import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";
import speakeasy from "speakeasy";

import { createAccount } from "../../../test-support/accounts";
import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

process.env.RATE_LIMIT_CREDENTIALS = "1000";
const database = useTestDatabase();
let prisma: typeof import("../../shared/prisma").prisma;
let app: FastifyInstance;

const post = async (userId: string, path: string, payload: object = {}) =>
  app.inject({
    method: "POST",
    url: `/auth/2fa/${path}`,
    cookies: { token: await testSession(app, { userId }) },
    payload,
  });
const isOn = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).twoFactorEnabled;
const failures = async (userId: string) => (await prisma.loginAttempt.findUnique({ where: { userId } }))?.attempts ?? 0;
const codeOf = (key: string) => speakeasy.totp({ secret: key, encoding: "base32" });

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  app = await routeApp();
});

beforeEach(async () => {
  await prisma.user.deleteMany({});
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

test("switching the second step on asks for the password, and a wrong one counts", async () => {
  await createAccount("ada");
  const setup = (await post("ada", "setup")).json();
  assert.equal("backupCodes" in setup, false, "codes that would never work are not handed out");
  const answer = { token: codeOf(setup.secret), secret: setup.secret };

  assert.equal((await post("ada", "verify-setup", answer)).statusCode, 400);
  assert.equal((await post("ada", "verify-setup", { ...answer, password: "wrong" })).statusCode, 400);
  assert.equal(await failures("ada"), 1);
  assert.equal(await isOn("ada"), false);

  const done = await post("ada", "verify-setup", { ...answer, password: "ada-pass" });
  assert.equal(done.statusCode, 200, done.body);
  assert.equal(done.json().backupCodes.length, 10);
  assert.equal(await isOn("ada"), true);
});

test("an account without a password can still switch it on", async () => {
  await createAccount("ext", {}, null);
  const setup = (await post("ext", "setup")).json();
  const done = await post("ext", "verify-setup", { token: codeOf(setup.secret), secret: setup.secret });
  assert.equal(done.statusCode, 200, done.body);
  assert.equal((await post("ext", "backup-codes")).statusCode, 200);
});

test("new backup codes ask for the password, and a wrong one changes nothing", async () => {
  const stored = JSON.stringify([{ code: "ABCD-EFGH", used: false }]);
  await createAccount("ada", {
    twoFactorEnabled: true,
    twoFactorSecret: "JBSWY3DPEHPK3PXP",
    twoFactorBackupCodes: stored,
  });
  const codes = async () => (await prisma.user.findUniqueOrThrow({ where: { id: "ada" } })).twoFactorBackupCodes;

  assert.equal((await post("ada", "backup-codes")).statusCode, 400);
  assert.equal((await post("ada", "backup-codes", { password: "wrong" })).statusCode, 400);
  assert.equal(await codes(), stored);
  assert.equal(await failures("ada"), 1);

  const fresh = await post("ada", "backup-codes", { password: "ada-pass" });
  assert.equal(fresh.statusCode, 200, fresh.body);
  assert.equal(fresh.json().backupCodes.length, 10);
  assert.notEqual(await codes(), stored);
});
