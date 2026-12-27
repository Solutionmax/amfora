import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { createAccount } from "../../../test-support/accounts";
import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

const database = useTestDatabase();
process.env.APP_URL = "http://localhost:3400";
let prisma: typeof import("../../shared/prisma").prisma;
let app: FastifyInstance;
let info: Record<string, unknown> = {};
let signals: Array<AbortSignal | null | undefined> = [];
const realFetch = globalThis.fetch;

const provider = {
  name: "one",
  displayName: "One",
  type: "oauth2",
  scope: "profile email",
  clientId: "client",
  clientSecret: "very-private",
  authorizationEndpoint: "https://idp.test/authorize",
  tokenEndpoint: "https://idp.test/token",
  userInfoEndpoint: "https://idp.test/userinfo",
};

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  app = await routeApp();
  await prisma.authProvider.create({ data: { ...provider, id: "one", enabled: true, autoRegister: true } });
  await createAccount("admin", { isAdmin: true });
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    signals.push(init?.signal);
    const answer = String(url).endsWith("/token") ? { access_token: "access", token_type: "Bearer" } : info;
    return new Response(JSON.stringify(answer), { status: 200 });
  }) as typeof fetch;
});

beforeEach(async () => {
  signals = [];
  await prisma.user.deleteMany({ where: { id: { not: "admin" } } });
  await prisma.authProvider.updateMany({ data: { enabled: false } });
  await prisma.authProvider.update({ where: { id: "one" }, data: { enabled: true, autoRegister: true } });
});

after(async () => {
  globalThis.fetch = realFetch;
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

const begin = async () => {
  const answer = await app.inject({ url: "/auth/providers/one/authorize" });
  assert.equal(answer.statusCode, 302, answer.body);
  return {
    state: new URL(answer.headers.location as string).searchParams.get("state") ?? "",
    binding: answer.cookies.find((cookie) => cookie.name === "oauth-binding")?.value ?? "",
  };
};
/** One sign in through the provider, as this person there. */
const signInAs = async (person: Record<string, unknown>, between: () => Promise<unknown> = async () => undefined) => {
  info = person;
  const { state, binding } = await begin();
  await between();
  return app.inject({
    url: `/auth/providers/one/callback?code=c&state=${state}`,
    cookies: { "oauth-binding": binding },
  });
};
const signedIn = (answer: Awaited<ReturnType<typeof signInAs>>) =>
  answer.cookies.some((cookie) => cookie.name === "token" && !!cookie.value);

test("a failed sign in goes back with a code only, never with a text or the name of the provider", async () => {
  await createAccount("anna");
  await createAccount("off", { isActive: false });
  await prisma.userAuthProvider.create({
    data: { userId: "off", providerId: "one", externalId: "off", metadata: '{"issuer":"https://idp.test"}' },
  });
  const person = { sub: "new", email: "new@example.test", email_verified: true };
  const set = (data: object) => () => prisma.authProvider.update({ where: { id: "one" }, data });
  const cases: Array<[string, () => Promise<{ headers: Record<string, unknown> }>]> = [
    ["oauth_error", async () => app.inject({ url: "/auth/providers/one/callback?error=access_denied" })],
    ["auth_failed", async () => app.inject({ url: "/auth/providers/one/callback" })],
    ["auth_failed", async () => app.inject({ url: "/auth/providers/one/callback?code=c" })],
    ["state_expired", async () => app.inject({ url: "/auth/providers/one/callback?code=c&state=unknown" })],
    ["email_in_use", () => signInAs({ ...person, email: "ANNA@example.test" })],
    ["account_inactive", () => signInAs({ ...person, sub: "off", email: "off@example.test" })],
    ["no_email", () => signInAs({ ...person, email_verified: false })],
    ["registration_disabled", () => signInAs(person, set({ autoRegister: false }))],
    ["provider_disabled", () => signInAs(person, set({ enabled: false }))],
  ];
  for (const [code, act] of cases) {
    assert.equal((await act()).headers.location, `http://localhost:3400/login?error=${code}`);
    await set({ enabled: true, autoRegister: true })();
  }
});

test("an administrator with a provider and no password still gets in, and no second step is asked", async () => {
  await createAccount("boss", { isAdmin: true, twoFactorEnabled: true, twoFactorSecret: "KEY" }, null);
  await prisma.userAuthProvider.create({
    data: { userId: "boss", providerId: "one", externalId: "boss", metadata: '{"issuer":"https://idp.test"}' },
  });
  assert.equal(signedIn(await signInAs({ sub: "boss", email: "boss@example.test", email_verified: true })), true);
});

test("somebody new whose short name is taken gets the whole address as user name", async () => {
  await createAccount("anna", { email: "somebody@example.test" });
  assert.equal(signedIn(await signInAs({ sub: "2", email: "anna@example.test", email_verified: true })), true);
  assert.equal(await prisma.user.count({ where: { username: "anna@example.test" } }), 1);
});

test("every request to a provider has an end", async () => {
  assert.equal(signedIn(await signInAs({ sub: "3", email: "three@example.test", email_verified: true })), true);
  assert.equal(signals.length >= 2, true);
  assert.equal(
    signals.every((signal) => signal instanceof AbortSignal),
    true
  );
});

test("a refused form gives a 400, and the log has the names of the fields and not the client secret", async (t) => {
  const cookies = { token: await testSession(app, { userId: "admin", isAdmin: true }) };
  const written: unknown[][] = [];
  t.mock.method(console, "error", (...line: unknown[]) => void written.push(line));
  const send = (method: "POST" | "PUT", url: string, payload: object) => app.inject({ method, url, cookies, payload });

  const update = await send("PUT", "/auth/providers/one", { ...provider, displayName: "" });
  assert.equal(update.statusCode, 400, update.body);
  assert.equal(JSON.stringify(written).includes("very-private"), false);
  assert.match(JSON.stringify(written), /displayName/);

  assert.equal((await send("POST", "/auth/providers", { name: "" })).statusCode, 400);
  assert.equal((await send("POST", "/auth/providers", { ...provider, issuerUrl: undefined })).statusCode, 400);
  assert.equal((await send("PUT", "/auth/providers/order", {})).statusCode, 400);
  const unknown = await send("PUT", "/auth/providers/order", { providers: [{ id: "none", sortOrder: 1 }] });
  assert.equal(unknown.statusCode, 400, unknown.body);
});
