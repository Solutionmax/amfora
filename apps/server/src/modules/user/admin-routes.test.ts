import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";
import { EmailService } from "../email/service";

// The users list, the page of one user and the reset mail an administrator sends, on the real routes.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
const sent: string[] = [];
const originalSend = EmailService.prototype.sendPasswordResetEmail;

const MB = 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;

const people = ["boss", "emma", "mark", "quiet"];

before(async () => {
  EmailService.prototype.sendPasswordResetEmail = async (to: string) => {
    sent.push(to);
  };
  ({ prisma } = await import("../../shared/prisma"));
  app = await routeApp();

  for (const id of people) {
    await prisma.user.create({
      data: {
        id,
        firstName: id,
        lastName: "Test",
        username: id,
        email: `${id}@example.test`,
        password: id === "quiet" ? null : "hash",
        isAdmin: id === "boss",
        isActive: id !== "mark",
        twoFactorEnabled: id === "emma",
      },
    });
  }
  await prisma.appConfig.update({ where: { key: "maxTotalStoragePerUser" }, data: { value: String(50 * MB) } });

  const folder = await prisma.folder.create({ data: { name: "Brand", objectName: "emma/brand", userId: "emma" } });
  const shared = await prisma.file.create({
    data: { name: "logo", extension: "svg", size: BigInt(2 * MB), objectName: "emma/logo.svg", userId: "emma" },
  });
  await prisma.file.create({
    data: {
      name: "notes",
      extension: "txt",
      size: BigInt(MB),
      objectName: "emma/notes.txt",
      userId: "emma",
      folderId: folder.id,
    },
  });
  await prisma.file.create({
    data: {
      name: "old",
      extension: "txt",
      size: BigInt(MB),
      objectName: "emma/old.txt",
      userId: "emma",
      deletedAt: new Date(),
    },
  });
  await prisma.share.create({
    data: {
      name: "Logo files",
      creator: { connect: { id: "emma" } },
      security: { create: {} },
      files: { connect: { id: shared.id } },
    },
  });
  await prisma.share.create({
    data: { name: "Ended", creator: { connect: { id: "emma" } }, security: { create: {} }, expiration: new Date(0) },
  });
  const link = await prisma.reverseShare.create({ data: { name: "Inbox", creatorId: "emma" } });
  await prisma.reverseShareFile.create({
    data: { name: "in", extension: "pdf", size: BigInt(3 * MB), objectName: "emma/in.pdf", reverseShareId: link.id },
  });
  await prisma.reverseShare.create({ data: { name: "Closed", creatorId: "emma", isActive: false } });
  await prisma.secret.create({
    data: {
      id: "s1",
      ciphertext: "x",
      proofHash: "p",
      verifierHash: "v",
      expiresAt: new Date(Date.now() + DAY_MS),
      creatorId: "emma",
    },
  });
  await prisma.passkey.create({
    data: { userId: "emma", credentialId: "cred-1", publicKey: Buffer.from("public-key-bytes"), name: "MacBook Air" },
  });
  const provider = await prisma.authProvider.create({
    data: { name: "authentik-test", displayName: "Authentik", type: "oidc", clientSecret: "provider-secret-value" },
  });
  await prisma.userAuthProvider.create({ data: { userId: "emma", providerId: provider.id, externalId: "ext-emma" } });
  await prisma.activityEvent.createMany({
    data: [
      {
        kind: "account",
        action: "account.signed_in",
        ownerId: "emma",
        place: "Madrid, Spain",
        createdAt: new Date("2026-12-01T09:12:00Z"),
      },
      { kind: "account", action: "account.signed_in", ownerId: "emma", createdAt: new Date("2026-11-01T09:12:00Z") },
      { kind: "account", action: "account.sign_in_failed", ownerId: "mark", createdAt: new Date() },
    ],
  });
  const design = await prisma.group.create({
    data: { name: "Design team", storageLimitBytes: BigInt(80 * MB), members: { create: [{ userId: "emma" }] } },
  });
  await prisma.group.create({ data: { name: "Finance", members: { create: [{ userId: "emma" }] } } });
  assert.ok(design.id);
});

after(async () => {
  EmailService.prototype.sendPasswordResetEmail = originalSend;
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

const as = async (userId: string) => ({ token: await testSession(app, { userId, isAdmin: userId === "boss" }) });
const get = async (url: string, userId?: string) =>
  app.inject({ method: "GET", url, cookies: userId ? await as(userId) : undefined });
// The reset route allows a few calls a minute per address; every call here comes from its own.
let caller = 0;
const post = async (url: string, userId?: string) =>
  app.inject({
    method: "POST",
    url,
    cookies: userId ? await as(userId) : undefined,
    remoteAddress: `10.0.0.${++caller}`,
  });
const setConfig = (key: string, value: string) => prisma.appConfig.update({ where: { key }, data: { value } });

test("the users list carries storage used, the limit that applies and the last sign in", async () => {
  const res = await get("/users", "boss");
  assert.equal(res.statusCode, 200, res.body);
  const byId = new Map(res.json().map((user: any) => [user.id, user]));
  const emma = byId.get("emma") as any;
  assert.equal(emma.storageUsedBytes, 7 * MB, "files, also in the trash, and received files count");
  assert.equal(emma.effectiveStorageLimitBytes, 80 * MB);
  assert.equal(emma.storageLimitSource, "group");
  assert.equal(emma.lastSignInAt, "2026-12-01T09:12:00.000Z");
  const quiet = byId.get("quiet") as any;
  assert.equal(quiet.storageUsedBytes, 0);
  assert.equal(quiet.effectiveStorageLimitBytes, 50 * MB);
  assert.equal(quiet.storageLimitSource, "default");
  assert.equal(quiet.lastSignInAt, null);
  assert.equal((byId.get("mark") as any).lastSignInAt, null, "a failed sign in is no sign in");
});

test("a session newer than the activity log counts as the last sign in", async () => {
  await testSession(app, { userId: "quiet", isAdmin: false });
  const res = await get("/users", "boss");
  const quiet = res.json().find((user: any) => user.id === "quiet");
  assert.ok(quiet.lastSignInAt, "the session made above is a sign in");
});

test("the users list stays for administrators", async () => {
  assert.equal((await get("/users", "emma")).statusCode, 403);
  assert.equal((await get("/users")).statusCode, 401);
});

test("the overview of one user has storage, counts, sign in methods and groups", async () => {
  const res = await get("/users/emma/overview", "boss");
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.deepEqual(body.user.email, "emma@example.test");
  assert.equal(body.storage.usedBytes, 7 * MB);
  assert.equal(body.storage.sharedBytes, 2 * MB);
  assert.equal(body.storage.receivedBytes, 3 * MB);
  assert.equal(body.storage.limitBytes, 80 * MB);
  assert.equal(body.storage.limitSource, "group");
  assert.equal(body.storage.groupLimitBytes, 80 * MB);
  assert.equal(body.storage.ownLimitBytes, null);
  assert.equal(body.storage.defaultLimitBytes, 50 * MB);
  assert.deepEqual(body.counts, { files: 2, folders: 1, openShares: 1, openReceiveLinks: 1, secrets: 1 });
  assert.equal(body.signIn.hasPassword, true);
  assert.equal(body.signIn.twoFactorEnabled, true);
  assert.equal(body.signIn.passkeys.length, 1);
  assert.equal(body.signIn.passkeys[0].name, "MacBook Air");
  assert.deepEqual(
    body.signIn.providers.map((p: any) => p.name),
    ["Authentik"]
  );
  assert.equal(body.signIn.lastSignInPlace, "Madrid, Spain");
  assert.deepEqual(
    body.groups.map((g: any) => g.name),
    ["Design team", "Finance"]
  );
  assert.doesNotMatch(res.body, /publicKey|provider-secret-value|public-key-bytes|clientSecret|"hash"/);
});

test("the overview answers 404 for nobody and refuses members", async () => {
  assert.equal((await get("/users/nobody/overview", "boss")).statusCode, 404);
  assert.equal((await get("/users/emma/overview", "emma")).statusCode, 403);
  assert.equal((await get("/users/emma/overview")).statusCode, 401);
});

test("a reset link is refused while email is off, and sent once it is on", async () => {
  await setConfig("smtpEnabled", "false");
  const off = await post("/users/emma/reset-link", "boss");
  assert.equal(off.statusCode, 409);
  assert.equal(off.json().code, "EMAIL_OFF");
  assert.equal(
    await prisma.passwordReset.count({ where: { userId: "emma" } }),
    0,
    "no token for a mail that cannot go"
  );

  await setConfig("smtpEnabled", "true");
  const res = await post("/users/emma/reset-link", "boss");
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(res.json(), { success: true });
  assert.deepEqual(sent, ["emma@example.test"]);
  assert.equal(await prisma.passwordReset.count({ where: { userId: "emma" } }), 1);
  const reset = await prisma.passwordReset.findFirstOrThrow({ where: { userId: "emma" } });
  assert.ok(!res.body.includes(reset.token), "the token never travels back");
});

test("a reset link is refused for a deactivated account, without password sign in, or for nobody", async () => {
  await setConfig("smtpEnabled", "true");
  const inactive = await post("/users/mark/reset-link", "boss");
  assert.equal(inactive.statusCode, 409);
  assert.equal(inactive.json().code, "USER_INACTIVE");

  assert.equal((await post("/users/nobody/reset-link", "boss")).json().code, "USER_NOT_FOUND");

  await setConfig("passwordAuthEnabled", "false");
  const noPassword = await post("/users/emma/reset-link", "boss");
  assert.equal(noPassword.statusCode, 409);
  assert.equal(noPassword.json().code, "PASSWORD_SIGN_IN_OFF");
  await setConfig("passwordAuthEnabled", "true");
});

test("a failing mail answers 502", async () => {
  await setConfig("smtpEnabled", "true");
  const working = EmailService.prototype.sendPasswordResetEmail;
  EmailService.prototype.sendPasswordResetEmail = async () => {
    throw new Error("connection refused");
  };
  try {
    const res = await post("/users/quiet/reset-link", "boss");
    assert.equal(res.statusCode, 502);
    assert.equal(res.json().code, "SEND_FAILED");
  } finally {
    EmailService.prototype.sendPasswordResetEmail = working;
  }
});

test("reset links are rate limited", async () => {
  const cookies = await as("boss");
  const statuses: number[] = [];
  for (let i = 0; i < 6; i++) {
    const res = await app.inject({
      method: "POST",
      url: "/users/nobody/reset-link",
      cookies,
      remoteAddress: "10.9.9.9",
    });
    statuses.push(res.statusCode);
  }
  assert.equal(statuses.at(-1), 429);
});

test("members cannot send reset links", async () => {
  assert.equal((await post("/users/quiet/reset-link", "emma")).statusCode, 403);
  assert.equal((await post("/users/quiet/reset-link")).statusCode, 401);
});
