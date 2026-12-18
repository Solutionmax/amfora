import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

// The update check end to end on the real routes: a signed manifest from a stubbed update host,
// a throwaway database for what administrators closed and for the versions this install ran.
const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const otaDir = fs.mkdtempSync(path.join(os.tmpdir(), "amfora-ota-"));
process.env.AMFORA_UPDATE_CHECK = "true";
process.env.AMFORA_UPDATE_URL = "https://updates.test/releases/latest.json";
process.env.AMFORA_RELEASE_PUBLIC_KEY = publicKey.export({ format: "der", type: "spki" }).subarray(12).toString("hex");
process.env.AMFORA_OTA_DIR = otaDir;

const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
let store: typeof import("./notice-store");
let running: string;

/** What the stubbed update host answers. */
let manifest: Record<string, unknown> = {};
const originalFetch = globalThis.fetch;

function signed(payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify(payload));
  return `${body.toString("base64url")}.${crypto.sign(null, body, privateKey).toString("base64url")}`;
}

const releaseOf = (version: string, security?: unknown) => ({
  purpose: "amfora-release",
  version,
  image: "ghcr.io/solutionmax/amfora",
  digest: `sha256:${"c".repeat(64)}`,
  notes: "A release.",
  released_at: "2026-12-18",
  ...(security === undefined ? {} : { security }),
});

const securityBlock = (level: string, fixedIn: string) => ({
  level,
  fixed_in: fixedIn,
  summary: "A share that had ended could still list its file names.",
  advisories: [{ id: "CVE-2026-12345", severity: "medium", summary: "File names of an ended share." }],
});

before(async () => {
  globalThis.fetch = (async () => new Response(signed(manifest), { status: 200 })) as typeof fetch;
  ({ prisma } = await import("../../shared/prisma"));
  store = await import("./notice-store");
  running = (await import("./current-version")).readCurrentVersion()!;
  app = await routeApp();

  for (const id of ["boss", "second", "member"]) {
    await prisma.user.create({
      data: {
        id,
        firstName: id,
        lastName: "Test",
        username: id,
        email: `${id}@example.test`,
        isAdmin: id !== "member",
      },
    });
  }
});

after(async () => {
  globalThis.fetch = originalFetch;
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
  fs.rmSync(otaDir, { recursive: true, force: true });
});

beforeEach(async () => {
  await prisma.updateNoticeDismissal.deleteMany();
  await prisma.versionStart.deleteMany();
  manifest = releaseOf("99.0.0");
});

const cookies = async (userId: string) => ({ token: await testSession(app, { userId, isAdmin: userId !== "member" }) });

async function statusFor(userId: string) {
  const response = await app.inject({
    method: "GET",
    url: "/update/status?refresh=true",
    cookies: await cookies(userId),
  });
  assert.equal(response.statusCode, 200, response.body);
  return response.json();
}

async function dismiss(userId: string | null, id: unknown) {
  return app.inject({
    method: "POST",
    url: "/update/notices/dismiss",
    cookies: userId ? await cookies(userId) : undefined,
    payload: { id },
  });
}

test("the status names the level, the security block and the corner notices", async () => {
  manifest = releaseOf("99.0.0", securityBlock("required", "99.0.0"));
  const status = await statusFor("boss");

  assert.equal(status.level, "required");
  assert.equal(status.updateAvailable, true);
  assert.deepEqual(status.security, {
    level: "required",
    fixedIn: "99.0.0",
    summary: "A share that had ended could still list its file names.",
    severity: "medium",
    advisories: [{ id: "CVE-2026-12345", severity: "medium", summary: "File names of an ended share." }],
  });
  assert.equal(status.updated, null);
  assert.deepEqual(status.notices, [{ level: "required", version: "99.0.0", dismissId: null }]);
});

test("a broken security block reads as an ordinary update", async () => {
  manifest = releaseOf("99.0.0", { ...securityBlock("panic", "99.0.0") });
  const status = await statusFor("boss");

  assert.equal(status.level, "available");
  assert.equal(status.security, null);
  assert.deepEqual(status.notices, [{ level: "available", version: "99.0.0", dismissId: "update.available.99.0.0" }]);
});

test("an install already past fixed_in gets the newer release as an ordinary update", async () => {
  manifest = releaseOf("99.0.0", securityBlock("required", running));
  const status = await statusFor("boss");

  assert.equal(status.level, "available");
  assert.equal(status.security, null);
});

test("no newer release, no notice and level none", async () => {
  manifest = releaseOf(running);
  const status = await statusFor("boss");

  assert.equal(status.level, "none");
  assert.deepEqual(status.notices, []);
});

test("only administrators may hide a notice", async () => {
  assert.equal((await dismiss(null, "update.available.99.0.0")).statusCode, 401);
  assert.equal((await dismiss("member", "update.available.99.0.0")).statusCode, 403);
  assert.equal(await prisma.updateNoticeDismissal.count(), 0);
});

test("a required update cannot be hidden, by any id", async () => {
  manifest = releaseOf("99.0.0", securityBlock("required", "99.0.0"));
  const refused = await dismiss("boss", "update.required.99.0.0");

  assert.equal(refused.statusCode, 409);
  assert.match(refused.json().error, /cannot be hidden/);
  assert.equal(await prisma.updateNoticeDismissal.count(), 0);
  assert.deepEqual(
    (await statusFor("boss")).notices.map((notice: { level: string }) => notice.level),
    ["required"]
  );
});

test("an id that is not a notice is refused", async () => {
  for (const id of ["overview.ready.1", "update.available.", "update.urgent.99.0.0", "x".repeat(81), ""]) {
    assert.equal((await dismiss("boss", id)).statusCode, 400, id);
  }
  assert.equal((await dismiss("boss", 42)).statusCode, 400);
  assert.equal(await prisma.updateNoticeDismissal.count(), 0);
});

test("a token that names nobody gets no status and hides nothing", async () => {
  const token = app.jwt.sign({ isAdmin: true });
  const status = await app.inject({ method: "GET", url: "/update/status", cookies: { token } });
  const hidden = await app.inject({
    method: "POST",
    url: "/update/notices/dismiss",
    cookies: { token },
    payload: { id: "update.available.99.0.0" },
  });

  assert.equal(status.statusCode, 401);
  assert.equal(hidden.statusCode, 401);
  assert.equal(await prisma.updateNoticeDismissal.count(), 0);
});

test("only a notice the corner shows right now can be hidden", async () => {
  assert.deepEqual(
    (await statusFor("boss")).notices.map((n: { dismissId: string }) => n.dismissId),
    ["update.available.99.0.0"]
  );

  for (const id of ["update.available.98.0.0", "update.recommended.99.0.0", "update.updated.99.0.0"]) {
    const refused = await dismiss("boss", id);
    assert.equal(refused.statusCode, 400, id);
    assert.match(refused.json().error, /not shown/);
  }
  assert.equal(await prisma.updateNoticeDismissal.count(), 0, "no rows for releases that were never shown");

  assert.equal((await dismiss("boss", "update.available.99.0.0")).statusCode, 200);
  assert.equal(await prisma.updateNoticeDismissal.count(), 1);
});

test("a hidden notice stays hidden for that administrator, until the next release", async () => {
  manifest = releaseOf("99.0.0", securityBlock("recommended", "99.0.0"));
  const [notice] = (await statusFor("boss")).notices;
  assert.deepEqual(notice, { level: "recommended", version: "99.0.0", dismissId: "update.recommended.99.0.0" });

  assert.equal((await dismiss("boss", notice.dismissId)).statusCode, 200);
  assert.equal((await dismiss("boss", notice.dismissId)).statusCode, 200, "twice is the same as once");

  const after = await statusFor("boss");
  assert.deepEqual(after.notices, []);
  assert.equal(after.level, "recommended", "the menu still knows, only the corner is quiet");
  assert.equal((await statusFor("second")).notices.length, 1, "another administrator still sees it");

  manifest = releaseOf("99.0.1", securityBlock("recommended", "99.0.0"));
  assert.deepEqual(
    (await statusFor("boss")).notices.map((n: { dismissId: string }) => n.dismissId),
    ["update.recommended.99.0.1"],
    "the next release shows again"
  );

  manifest = releaseOf("99.0.0", securityBlock("required", "99.0.0"));
  assert.equal((await statusFor("boss")).notices[0].level, "required", "the same release turning required");
});

test("a dismissal goes with the account", async () => {
  await prisma.user.create({
    data: { id: "gone", firstName: "g", lastName: "g", username: "gone", email: "gone@example.test", isAdmin: true },
  });
  await statusFor("gone");
  assert.equal((await dismiss("gone", "update.available.99.0.0")).statusCode, 200);
  await prisma.user.delete({ where: { id: "gone" } });
  assert.equal(await prisma.updateNoticeDismissal.count({ where: { userId: "gone" } }), 0);
});

test("the first start of an installation is not an update", async () => {
  await prisma.user.deleteMany({ where: { id: { in: ["boss", "second", "member"] } } });
  try {
    await store.recordVersionStart("2.6.0");
    const start = await prisma.versionStart.findUniqueOrThrow({ where: { version: "2.6.0" } });
    assert.equal(start.isUpdate, false);
    assert.equal(start.previous, null);
    assert.equal(await store.recentUpdate("2.6.0"), null);
  } finally {
    for (const id of ["boss", "second", "member"]) {
      await prisma.user.create({
        data: {
          id,
          firstName: id,
          lastName: "Test",
          username: id,
          email: `${id}@example.test`,
          isAdmin: id !== "member",
        },
      });
    }
  }
});

test("the first start on 2.6.0 of an installation in use is an update from an unknown version", async () => {
  const at = new Date("2026-12-18T10:12:00Z");
  await store.recordVersionStart("2.6.0", at);

  assert.deepEqual(await store.recentUpdate("2.6.0", new Date("2026-12-18T12:00:00Z")), {
    version: "2.6.0",
    previous: null,
    at,
  });
});

test("a start on a newer version records the one before, once", async () => {
  await store.recordVersionStart("2.6.0", new Date("2026-12-01T09:00:00Z"));
  const at = new Date("2026-12-17T21:40:00Z");
  await store.recordVersionStart("2.6.1", at);
  await store.recordVersionStart("2.6.1", new Date("2026-12-18T08:00:00Z"));

  assert.deepEqual(await store.recentUpdate("2.6.1", new Date("2026-12-18T09:00:00Z")), {
    version: "2.6.1",
    previous: "2.6.0",
    at,
  });
  assert.equal(await prisma.versionStart.count(), 2);
});

test("a rollback is not told as an update", async () => {
  await store.recordVersionStart("2.6.0", new Date("2026-12-01T09:00:00Z"));
  await store.recordVersionStart("2.6.1", new Date("2026-12-10T09:00:00Z"));
  await store.recordVersionStart("2.6.0", new Date("2026-12-11T09:00:00Z"));

  assert.equal(await store.recentUpdate("2.6.0", new Date("2026-12-11T10:00:00Z")), null);
  const start = await prisma.versionStart.findUniqueOrThrow({ where: { version: "2.6.0" } });
  assert.equal(start.previous, "2.6.1");
});

test("the next beta is an update too, a step back to the one before is not", async () => {
  const at = new Date("2026-12-18T21:00:00Z");
  await store.recordVersionStart("2.6.0-beta.1", new Date("2026-12-17T21:00:00Z"));
  await store.recordVersionStart("2.6.0-beta.2", at);

  assert.deepEqual(await store.recentUpdate("2.6.0-beta.2", new Date("2026-12-18T22:00:00Z")), {
    version: "2.6.0-beta.2",
    previous: "2.6.0-beta.1",
    at,
  });

  await store.recordVersionStart("2.6.0-beta.1", new Date("2026-12-18T23:00:00Z"));
  assert.equal(await store.recentUpdate("2.6.0-beta.1", new Date("2026-12-18T23:30:00Z")), null);
});

test("the update is told for seven days, then no more", async () => {
  const at = new Date("2026-12-10T12:00:00Z");
  await store.recordVersionStart("2.6.0-beta.1", new Date("2026-12-01T12:00:00Z"));
  await store.recordVersionStart("2.6.0", at);

  assert.ok(await store.recentUpdate("2.6.0", new Date("2026-12-17T11:59:00Z")), "a beta to its release is an update");
  assert.equal(await store.recentUpdate("2.6.0", new Date("2026-12-17T12:01:00Z")), null);
  assert.equal(await store.recentUpdate("2.6.1", new Date("2026-12-11T12:00:00Z")), null, "another version runs");
  assert.equal(await store.recentUpdate(null), null);
});

test("after an update the corner shows it in green above the next one, each hidden on its own", async () => {
  await store.recordVersionStart(running, new Date(Date.now() - 60 * 60 * 1000));
  manifest = releaseOf("99.0.0", securityBlock("required", "99.0.0"));

  const status = await statusFor("boss");
  assert.equal(status.updated.version, running);
  assert.deepEqual(
    status.notices.map((n: { level: string }) => n.level),
    ["updated", "required"]
  );

  assert.equal((await dismiss("boss", `update.updated.${running}`.toLowerCase())).statusCode, 200);
  assert.deepEqual(
    (await statusFor("boss")).notices.map((n: { level: string }) => n.level),
    ["required"]
  );
  assert.equal((await statusFor("second")).notices.length, 2);
});
