import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";
import speakeasy from "speakeasy";

import { createAccount, signIn } from "../../../test-support/accounts";
import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";
import { VirtualAuthenticator } from "../../../test-support/virtual-authenticator";

/**
 * An administrator of an installation that ran 2.6.0 gets in after the upgrade, whatever is stored.
 * Signing in through an external provider is in auth-providers/callback-errors.test.ts.
 */
process.env.RATE_LIMIT_CREDENTIALS = "1000";
process.env.APP_URL = "http://localhost:3000";
const database = useTestDatabase();
let prisma: typeof import("../../shared/prisma").prisma;
let app: FastifyInstance;

// Every value was accepted by the settings page of 2.6.0.
const BROKEN: Record<string, string[]> = {
  passwordMinLength: ["", "0", "-3", "4", "64", "999999", "abc"],
  maxLoginAttempts: ["", "0", "-3", "999999", "abc"],
  loginBlockDuration: ["", "0", "-3", "999999", "abc"],
};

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

async function withEveryStoredSetting(check: (label: string) => Promise<void>) {
  for (const [key, values] of Object.entries(BROKEN)) {
    const { value: old } = await prisma.appConfig.findUniqueOrThrow({ where: { key } });
    for (const value of values) {
      await prisma.appConfig.update({ where: { key }, data: { value } });
      await check(`${key}=${value}`);
    }
    await prisma.appConfig.update({ where: { key }, data: { value: old } });
  }
}

test("with a password of any length, after one mistake", async () => {
  await createAccount("boss", { isAdmin: true }, "x1");
  await withEveryStoredSetting(async (label) => {
    assert.equal((await signIn(app, "boss", "wrong")).statusCode, 400, label);
    const answer = await signIn(app, "boss@example.test", "x1");
    assert.equal(answer.statusCode, 200, `${label}: ${answer.body}`);
  });
});

test("with a second step: the code of the app, or a backup code that was printed before", async () => {
  const { base32 } = speakeasy.generateSecret({ length: 32 });
  await createAccount("boss", {
    isAdmin: true,
    twoFactorEnabled: true,
    twoFactorVerified: true,
    twoFactorSecret: base32,
    twoFactorBackupCodes: JSON.stringify([
      { code: "AAAA-1111", used: true },
      { code: "BBBB-2222", used: false },
    ]),
  });
  const secondStep = async (code: string) => {
    const { userId, challengeId } = (await signIn(app, "boss", "boss-pass")).json();
    return app.inject({ method: "POST", url: "/auth/2fa/login", payload: { userId, challengeId, token: code } });
  };
  const byApp = await secondStep(speakeasy.totp({ secret: base32, encoding: "base32" }));
  assert.equal(byApp.statusCode, 200, byApp.body);
  const byPaper = await secondStep("BBBB-2222");
  assert.equal(byPaper.statusCode, 200, byPaper.body);
});

test("with a passkey, and a session from before the upgrade goes on", async () => {
  await createAccount("boss", { isAdmin: true });
  const cookies = { token: await testSession(app, { userId: "boss", isAdmin: true }) };
  const post = (url: string, payload: object) => app.inject({ method: "POST", url, payload, cookies });
  const key = new VirtualAuthenticator("localhost", "http://localhost:3000", "boss");
  const asked = await post("/auth/passkeys/register/options", { password: "boss-pass" });
  assert.equal(asked.statusCode, 200, asked.body);
  const { challenge } = asked.json();
  assert.equal((await post("/auth/passkeys/register/verify", { response: key.register(challenge) })).statusCode, 200);

  await withEveryStoredSetting(async (label) => {
    const options = await app.inject({ method: "POST", url: "/auth/passkeys/login/options", payload: {} });
    const response = key.assert(options.json().challenge);
    const answer = await app.inject({ method: "POST", url: "/auth/passkeys/login/verify", payload: { response } });
    assert.equal(answer.statusCode, 200, `${label}: ${answer.body}`);
    assert.equal((await app.inject({ url: "/auth/me", cookies })).statusCode, 200, label);
  });
});

test("two accounts that differ only in capitals both keep their own way in", async () => {
  await createAccount("boss", { isAdmin: true, email: "boss@example.test" }, "first-pass");
  await createAccount("twin", { email: "Boss@Example.test" }, "second-pass");
  const idOf = async (email: string, pass: string) => (await signIn(app, email, pass)).json().user?.id;
  assert.equal(await idOf("boss@example.test", "first-pass"), "boss");
  assert.equal(await idOf("Boss@Example.test", "second-pass"), "twin");
  assert.equal(await idOf("twin", "second-pass"), "twin");
});
