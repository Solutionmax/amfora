import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";
import speakeasy from "speakeasy";

import { createAccount, setConfig, signIn } from "../../../test-support/accounts";
import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

process.env.RATE_LIMIT_CREDENTIALS = "1000";
process.env.APP_URL = "http://localhost:3000";
const database = useTestDatabase();
let prisma: typeof import("../../shared/prisma").prisma;
let app: FastifyInstance;

const LIMIT = 3;
const PAUSE_SECONDS = 600;
const totpSecret = speakeasy.generateSecret({ length: 32 }).base32;
/** The code of now, or of a step before or after it. */
const codeAt = (offset = 0) =>
  speakeasy.totp({ secret: totpSecret, encoding: "base32", time: Math.floor(Date.now() / 1000) + offset * 30 });
const WRONG_CODE = "000000";

const secondStep = {
  twoFactorEnabled: true,
  twoFactorVerified: true,
  twoFactorSecret: totpSecret,
  twoFactorBackupCodes: JSON.stringify([{ code: "ABCD-EFGH", used: false }]),
};
const enterCode = (challenge: { userId: string; challengeId: string }, code: string, rememberDevice = false) =>
  app.inject({
    method: "POST",
    url: "/auth/2fa/login",
    payload: { userId: challenge.userId, challengeId: challenge.challengeId, token: code, rememberDevice },
  });
const failures = async (userId: string) => (await prisma.loginAttempt.findUnique({ where: { userId } }))?.attempts ?? 0;
const fail = (userId: string, attempts: number, secondsAgo = 0) =>
  prisma.loginAttempt.create({
    data: { userId, attempts, lastAttempt: new Date(Date.now() - secondsAgo * 1000) },
  });

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  app = await routeApp();
  await createAccount("admin", { isAdmin: true });
  await setConfig("maxLoginAttempts", String(LIMIT));
  await setConfig("loginBlockDuration", String(PAUSE_SECONDS));
});

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: { not: "admin" } } });
  await prisma.activityEvent.deleteMany({});
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

test("the first right password after an old mistake signs in and clears the counter", async () => {
  await createAccount("bob");
  await fail("bob", 1, PAUSE_SECONDS + 1);
  const answer = await signIn(app, "bob", "bob-pass");
  assert.equal(answer.statusCode, 200, answer.body);
  assert.equal(await failures("bob"), 0);
});

test("two right passwords at the same moment after a mistake both sign in", async () => {
  await createAccount("bob");
  await fail("bob", 1);
  const answers = await Promise.all([signIn(app, "bob", "bob-pass"), signIn(app, "bob", "bob-pass")]);
  assert.deepEqual(
    answers.map((answer) => answer.statusCode),
    [200, 200]
  );
});

test("without the right password every account answers like a name that does not exist", async () => {
  await createAccount("active");
  await createAccount("inactive", { isActive: false });
  await createAccount("external", {}, null);
  await createAccount("blocked");
  await fail("blocked", LIMIT);

  const unknown = await signIn(app, "nobody", "wrong");
  for (const name of ["active", "inactive", "external", "blocked"]) {
    const answer = await signIn(app, name, "wrong");
    assert.equal(answer.statusCode, unknown.statusCode, name);
    assert.equal(answer.body, unknown.body, name);
  }
});

test("a pause is no help for guessing: the right password gets the same answer, and is not counted", async () => {
  await createAccount("paused");
  await fail("paused", LIMIT);
  assert.equal((await signIn(app, "paused", "paused-pass")).body, (await signIn(app, "nobody", "x")).body);
  assert.equal(await failures("paused"), LIMIT);
  const line = await prisma.activityEvent.findFirstOrThrow({ where: { ownerId: "paused" } });
  assert.match(line.detail ?? "", /Too many failed attempts/, "the owner can read the reason in the activity log");
});

test("with the right password somebody hears that the account is inactive", async () => {
  await createAccount("inactive", { isActive: false });
  assert.match((await signIn(app, "inactive", "inactive-pass")).json().error, /inactive/i);
});

test("wrong codes count for the account, over several password steps", async () => {
  await createAccount("mfa", secondStep);
  for (let attempt = 1; attempt <= LIMIT; attempt++) {
    const step = await signIn(app, "mfa", "mfa-pass");
    assert.equal(step.json().requiresTwoFactor, true, step.body);
    assert.equal((await enterCode(step.json(), WRONG_CODE)).statusCode, 400);
    assert.equal(await failures("mfa"), attempt, "a new password step does not clear the counter");
  }
  assert.equal((await signIn(app, "mfa", "mfa-pass")).statusCode, 400, "the account is paused");
});

test("a pause also stops a code for a password step that was open already", async () => {
  await createAccount("mfa", secondStep);
  const step = (await signIn(app, "mfa", "mfa-pass")).json();
  await fail("mfa", LIMIT);
  assert.equal((await enterCode(step, codeAt())).statusCode, 400);
});

test("a complete sign in with a code clears the counter", async () => {
  await createAccount("mfa", secondStep);
  await fail("mfa", LIMIT - 1);
  const answer = await enterCode((await signIn(app, "mfa", "mfa-pass")).json(), codeAt());
  assert.equal(answer.statusCode, 200, answer.body);
  assert.equal(await failures("mfa"), 0);
});

test("a code opens the door once, the next one works again, and a used one is no failure", async () => {
  await createAccount("codes", secondStep);
  const step = async () => (await signIn(app, "codes", "codes-pass")).json();
  const code = codeAt();
  assert.equal((await enterCode(await step(), code)).statusCode, 200);
  const again = await enterCode(await step(), code);
  assert.equal(again.statusCode, 400);
  assert.match(again.json().error, /used before/);
  assert.equal(await failures("codes"), 0);
  assert.equal((await enterCode(await step(), codeAt(-1))).statusCode, 400, "an older code is not a way around it");
  assert.equal((await enterCode(await step(), codeAt(1))).statusCode, 200);
});

test("a remembered device skips the code, and is forgotten with the step it passed", async () => {
  await createAccount("device", secondStep);
  const answer = await enterCode((await signIn(app, "device", "device-pass")).json(), codeAt(), true);
  const cookie = answer.cookies.find((entry) => entry.name === "trusted-device")?.value ?? "";
  assert.equal(cookie.length, 64, answer.body);
  const cookies = { "trusted-device": cookie };
  assert.ok((await signIn(app, "device", "device-pass", cookies)).json().user, "no code asked");
  assert.equal((await signIn(app, "device", "wrong", cookies)).statusCode, 400, "the password still is");

  // A new second step, with the row of the old one still there as an older version left it.
  await prisma.user.update({ where: { id: "device" }, data: { twoFactorSecret: "JBSWY3DPEHPK3PXP" } });
  assert.equal((await signIn(app, "device", "device-pass", cookies)).json().requiresTwoFactor, true);
});

test("switching the second step off, a new password and deactivating all forget the remembered devices", async () => {
  const ways: Record<string, () => Promise<{ statusCode: number; body: string }>> = {
    "second step off": async () =>
      app.inject({
        method: "POST",
        url: "/auth/2fa/disable",
        cookies: { token: await testSession(app, { userId: "device" }) },
        payload: { password: "device-pass" },
      }),
    "a new password": async () =>
      app.inject({
        method: "PUT",
        url: "/users",
        cookies: { token: await testSession(app, { userId: "device" }) },
        payload: { id: "device", password: "another-password", currentPassword: "device-pass" },
      }),
    "a reset link": async () => {
      await prisma.passwordReset.create({
        data: { userId: "device", token: "old-style", expiresAt: new Date(Date.now() + 60000) },
      });
      return app.inject({
        method: "POST",
        url: "/auth/reset-password",
        payload: { token: "old-style", password: "another-password" },
      });
    },
    deactivating: async () =>
      app.inject({
        method: "PATCH",
        url: "/users/device/deactivate",
        cookies: { token: await testSession(app, { userId: "admin", isAdmin: true }) },
      }),
  };
  for (const [name, act] of Object.entries(ways)) {
    await prisma.user.deleteMany({ where: { id: "device" } });
    await createAccount("device", secondStep);
    await prisma.trustedDevice.create({
      data: { userId: "device", deviceHash: name, expiresAt: new Date(Date.now() + 1e9) },
    });
    const answer = await act();
    assert.equal(answer.statusCode, 200, `${name}: ${answer.body}`);
    assert.equal(await prisma.trustedDevice.count({ where: { userId: "device" } }), 0, name);
  }
});

test("a reset link lifts the pause: the new password works at once", async () => {
  await createAccount("bob");
  await fail("bob", LIMIT);
  await prisma.passwordReset.create({
    data: { userId: "bob", token: "raw-token", expiresAt: new Date(Date.now() + 60000) },
  });
  const reset = await app.inject({
    method: "POST",
    url: "/auth/reset-password",
    payload: { token: "raw-token", password: "new-password-1" },
  });
  assert.equal(reset.statusCode, 200, "a link that was out before the upgrade still works");
  assert.equal((await signIn(app, "bob", "new-password-1")).statusCode, 200);
});

test("capitals in a mail address do not matter, an exact match goes first", async () => {
  await createAccount("old", { email: "Mixed@Example.test" });
  assert.equal((await signIn(app, "mixed@example.test", "old-pass")).json().user?.id, "old");

  // Two accounts an older version accepted.
  await createAccount("twin1", { email: "twin@example.test" });
  await createAccount("twin2", { email: "TWIN@example.test" });
  assert.equal((await signIn(app, "twin@example.test", "twin1-pass")).json().user?.id, "twin1");
  assert.equal((await signIn(app, "TWIN@example.test", "twin2-pass")).json().user?.id, "twin2");
});

test("a user name that is the mail address of another account keeps nobody out", async () => {
  // Stored by an older version; the taker is the older account.
  await createAccount("taker", { username: "victim@example.test" });
  await createAccount("victim");
  assert.equal((await signIn(app, "victim@example.test", "victim-pass")).json().user?.id, "victim");
  assert.equal(await failures("taker"), 0);
  assert.equal((await signIn(app, "victim@example.test", "taker-pass")).json().user?.id, "taker");
  assert.equal(await failures("victim"), 1, "the taker cannot guess at the other password without being counted");
});

test("nobody can take the address or name of another as their own, in any way", async () => {
  await createAccount("anna", { username: "anna@work.test" });
  await createAccount("bob");
  const update = async (data: Record<string, unknown>) =>
    app.inject({
      method: "PUT",
      url: "/users",
      cookies: { token: await testSession(app, { userId: "bob" }) },
      payload: { id: "bob", currentPassword: "bob-pass", ...data },
    });
  for (const data of [
    { username: "anna@example.test" },
    { username: "ANNA@example.test" },
    { email: "anna@work.test" },
    { email: "ANNA@example.test" },
  ]) {
    const answer = await update(data);
    assert.equal(answer.statusCode, 400, JSON.stringify(data));
    assert.match(answer.json().error, /^User with this (email|username) already exists$/);
  }
  assert.equal((await update({ username: "bob@example.test" })).statusCode, 200, "your own address is yours");

  const payload = { firstName: "N", lastName: "N", password: "long-enough-1" };
  const register = await app.inject({
    method: "POST",
    url: "/auth/register",
    cookies: { token: await testSession(app, { userId: "admin", isAdmin: true }) },
    payload: { ...payload, username: "newcomer", email: "Anna@Example.test" },
  });
  assert.equal(register.statusCode, 400, register.body);
  await prisma.inviteToken.create({
    data: { token: "raw-invite", createdBy: "admin", expiresAt: new Date(Date.now() + 60000) },
  });
  const invited = await app.inject({
    method: "POST",
    url: "/register-with-invite",
    payload: { ...payload, token: "raw-invite", username: "anna@example.test", email: "new@example.test" },
  });
  assert.equal(invited.statusCode, 400);
  assert.equal(invited.json().error, "Username already exists");
});

test("a collision from before does not stop somebody from changing the rest of the profile", async () => {
  await createAccount("victim");
  await createAccount("taker", { username: "victim@example.test" });
  const answer = await app.inject({
    method: "PUT",
    url: "/users",
    cookies: { token: await testSession(app, { userId: "taker" }) },
    payload: { id: "taker", username: "victim@example.test", email: "taker@example.test", firstName: "New" },
  });
  assert.equal(answer.statusCode, 200, answer.body);
});

test("forgot password answers the same for everybody, also when the mail cannot go out", async () => {
  await createAccount("bob");
  await setConfig("smtpEnabled", "false");
  const ask = (email: string) => app.inject({ method: "POST", url: "/auth/forgot-password", payload: { email } });
  const known = await ask("bob@example.test");
  const unknown = await ask("nobody@example.test");
  assert.equal(known.statusCode, 200, known.body);
  assert.equal(known.body, unknown.body);
});

test("reset and invite links are not readable in the database, and the stored value opens nothing", async () => {
  await createAccount("bob");
  const { EmailService } = await import("../email/service");
  const original = EmailService.prototype.sendPasswordResetEmail;
  let sent = { to: "", token: "" };
  EmailService.prototype.sendPasswordResetEmail = async (to: string, token: string) => {
    sent = { to, token };
  };
  try {
    await app.inject({ method: "POST", url: "/auth/forgot-password", payload: { email: "BOB@example.test" } });
    for (let i = 0; i < 100 && !sent.token; i++) await new Promise((resolve) => setTimeout(resolve, 10));
  } finally {
    EmailService.prototype.sendPasswordResetEmail = original;
  }
  assert.equal(sent.to, "bob@example.test", "to the address of the account, not the one that was typed");
  const row = await prisma.passwordReset.findFirstOrThrow({ where: { userId: "bob" } });
  assert.equal(row.token.includes(sent.token), false);
  const reset = (token: string) =>
    app.inject({ method: "POST", url: "/auth/reset-password", payload: { token, password: "new-password-1" } });
  assert.equal((await reset(row.token)).statusCode, 400);
  assert.equal((await reset(sent.token)).statusCode, 200);

  const invite = await app.inject({
    method: "POST",
    url: "/invite-tokens",
    cookies: { token: await testSession(app, { userId: "admin", isAdmin: true }) },
  });
  const { token } = invite.json();
  const stored = await prisma.inviteToken.findFirstOrThrow({ orderBy: { createdAt: "desc" } });
  assert.equal(stored.token.includes(token), false);
  const valid = async (value: string) => (await app.inject({ url: `/invite-tokens/${value}` })).json().valid;
  assert.equal(await valid(token), true);
  assert.equal(await valid(encodeURIComponent(stored.token)), false);
});

test("an answer never shows what the database said", async () => {
  const answer = await app.inject({
    method: "PATCH",
    url: "/users/nobody/deactivate",
    cookies: { token: await testSession(app, { userId: "admin", isAdmin: true }) },
  });
  assert.equal(answer.statusCode, 400);
  assert.equal(answer.json().error, "Not found.");
});
