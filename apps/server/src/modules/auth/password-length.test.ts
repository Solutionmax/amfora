import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { createAccount, setConfig, signIn } from "../../../test-support/accounts";
import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

process.env.RATE_LIMIT_CREDENTIALS = "1000";
const database = useTestDatabase();
let prisma: typeof import("../../shared/prisma").prisma;
let app: FastifyInstance;
let admin: string;

const words = (length: number) => "x".repeat(length);

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  await createAccount("admin", { isAdmin: true }, "abc");
  await createAccount("member");
  // The setting is raised before the server starts: this is what locked everybody out.
  await setConfig("passwordMinLength", "20");
  app = await routeApp();
  admin = await testSession(app, { userId: "admin", isAdmin: true });
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

test("an existing password signs in whatever its length and whatever the setting", async () => {
  const answer = await signIn(app, "admin", "abc");
  assert.equal(answer.statusCode, 200, answer.body);
  assert.equal(answer.json().user.id, "admin");
});

test("a wrong short password is a wrong password, not a length problem", async () => {
  const answer = await signIn(app, "admin", "ab");
  assert.equal(answer.statusCode, 400);
  assert.equal(answer.json().error, "Invalid credentials");
});

/** Every way to set a new password, as a function of the password. */
const ways: Record<string, (pass: string) => Promise<{ statusCode: number; body: string }>> = {
  "an administrator adds a user": (pass) =>
    app.inject({
      method: "POST",
      url: "/auth/register",
      cookies: { token: admin },
      payload: {
        firstName: "New",
        lastName: "User",
        username: `new${pass.length}`,
        email: `new${pass.length}@example.test`,
        password: pass,
      },
    }),
  "an administrator changes a password": (pass) =>
    app.inject({
      method: "PUT",
      url: "/users",
      cookies: { token: admin },
      payload: { id: "member", password: pass },
    }),
  "a reset link": async (pass) => {
    const token = `token-${pass.length}`;
    await prisma.passwordReset.create({
      data: { userId: "member", token, expiresAt: new Date(Date.now() + 60000) },
    });
    return app.inject({ method: "POST", url: "/auth/reset-password", payload: { token, password: pass } });
  },
  "an invite link": async (pass) => {
    const token = `invite-${pass.length}`;
    await prisma.inviteToken.create({
      data: { token, createdBy: "admin", expiresAt: new Date(Date.now() + 60000) },
    });
    return app.inject({
      method: "POST",
      url: "/register-with-invite",
      payload: {
        token,
        firstName: "Inv",
        lastName: "Ited",
        username: `invited${pass.length}`,
        email: `invited${pass.length}@example.test`,
        password: pass,
      },
    });
  },
};

for (const [name, setPassword] of Object.entries(ways)) {
  test(`${name}: the length follows the setting as it is now, without a restart`, async () => {
    await setConfig("passwordMinLength", "6");
    const allowed = await setPassword(words(6));
    assert.ok(allowed.statusCode < 300, allowed.body);

    await setConfig("passwordMinLength", "12");
    const refused = await setPassword(words(11));
    assert.equal(refused.statusCode, 400, refused.body);
    assert.equal(JSON.parse(refused.body).error, "Password must be at least 12 characters long");
    const long = await setPassword(words(12));
    assert.ok(long.statusCode < 300, long.body);
  });
}

test("a request without a body or with a password that is no text is refused as a bad request", async () => {
  const none = await app.inject({ method: "POST", url: "/auth/reset-password" });
  assert.equal(none.statusCode, 400, none.body);
  const object = await app.inject({
    method: "POST",
    url: "/auth/reset-password",
    payload: { token: "x", password: { length: 100 } },
  });
  assert.equal(object.statusCode, 400, object.body);
});

test("sign up and reset pages can read the current minimum", async () => {
  await setConfig("passwordMinLength", "14");
  assert.equal((await app.inject({ url: "/auth/config" })).json().passwordMinLength, 14);
});
