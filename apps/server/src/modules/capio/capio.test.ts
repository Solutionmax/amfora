import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";
import { isRouteAllowed } from "../api-key/key";
import { FileService } from "../file/service";
import { keepsOnDelete } from "./caller";

// Capio in the app, end to end on the real routes: recognising the key, labelling what it
// uploads and shares, the Capio page, and keeping a capture after its link ends.
const database = useTestDatabase();

const CAPIO_AGENT = "Capio/0.9.0 (macOS)";
const stored = new Map<string, number>();
const originals = {
  size: FileService.prototype.getObjectSize,
  copy: FileService.prototype.copyObject,
  remove: FileService.prototype.deleteObject,
  abortAll: FileService.prototype.abortMultipartUploads,
};

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;

before(async () => {
  FileService.prototype.abortMultipartUploads = async () => undefined;
  FileService.prototype.copyObject = async (source, destination) => {
    stored.set(destination, stored.get(source)!);
  };
  FileService.prototype.deleteObject = async () => undefined;
  FileService.prototype.getObjectSize = async (objectName: string) => {
    const size = stored.get(objectName);
    if (size === undefined) throw Object.assign(new Error("NotFound"), { name: "NotFound" });
    return size;
  };
  ({ prisma } = await import("../../shared/prisma"));
  app = await routeApp();
  for (const id of ["emma", "olaf"]) {
    await prisma.user.create({
      data: { id, firstName: id, lastName: "Test", username: id, email: `${id}@example.test` },
    });
  }
});

after(async () => {
  FileService.prototype.getObjectSize = originals.size;
  FileService.prototype.copyObject = originals.copy;
  FileService.prototype.deleteObject = originals.remove;
  FileService.prototype.abortMultipartUploads = originals.abortAll;
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

beforeEach(async () => {
  stored.clear();
  await prisma.share.deleteMany();
  await prisma.shareSecurity.deleteMany();
  await prisma.file.deleteMany();
  await prisma.folder.deleteMany();
  await prisma.apiKey.deleteMany();
});

const cookies = async (userId: string) => ({ token: await testSession(app, { userId, isAdmin: false }) });

async function createKey(userId: string, name: string, scope: "read" | "full" = "full") {
  const response = await app.inject({
    method: "POST",
    url: "/api-keys",
    cookies: await cookies(userId),
    payload: { name, scope },
  });
  assert.equal(response.statusCode, 201, response.body);
  return response.json() as { token: string; apiKey: { id: string } };
}

const asCapio = (token: string, extra: Record<string, string> = {}) => ({
  authorization: `Bearer ${token}`,
  "user-agent": CAPIO_AGENT,
  ...extra,
});

let objectCount = 0;
/** A file registered through POST /files, as Capio does after its upload to storage. */
async function upload(headers: Record<string, string>, userId: string, name: string, folderId?: string) {
  const objectName = `${userId}/${Date.now()}-${objectCount++}-${name}`;
  stored.set(objectName, 2048);
  const response = await app.inject({
    method: "POST",
    url: "/files",
    headers,
    payload: { name, extension: name.split(".").pop(), size: 2048, objectName, ...(folderId ? { folderId } : {}) },
  });
  assert.equal(response.statusCode, 201, response.body);
  return response.json().file as { id: string; folderId: string | null; source: string | null };
}

test("the key is recognised as Capio on its first call, before the handler runs", async () => {
  const { token, apiKey } = await createKey("emma", "MacBook Pro");
  const response = await app.inject({
    method: "GET",
    url: "/files",
    headers: asCapio(token, { "x-capio-device": "MacBook Pro" }),
  });
  assert.equal(response.statusCode, 200, response.body);

  const key = await prisma.apiKey.findUniqueOrThrow({ where: { id: apiKey.id } });
  assert.equal(key.client, "capio");
  assert.equal(key.clientVersion, "0.9.0");
  assert.equal(key.clientPlatform, "macOS");
  assert.equal(key.clientDevice, "MacBook Pro");
  assert.ok(key.clientSeenAt);

  const list = await app.inject({ method: "GET", url: "/api-keys", cookies: await cookies("emma") });
  const listed = list.json().apiKeys[0];
  assert.equal(listed.client, "capio");
  assert.equal(listed.clientDevice, "MacBook Pro");
});

test("another program is not recognised, and its uploads carry no label", async () => {
  const { token, apiKey } = await createKey("emma", "Backup script");
  const file = await upload({ authorization: `Bearer ${token}`, "user-agent": "curl/8.5.0" }, "emma", "notes.txt");
  assert.equal(file.source, null);
  assert.equal(file.folderId, null);
  assert.equal((await prisma.apiKey.findUniqueOrThrow({ where: { id: apiKey.id } })).client, null);
});

test("recognition grants nothing: no extra routes, no extra scope", async () => {
  const read = await createKey("emma", "Read key", "read");
  const write = await app.inject({
    method: "POST",
    url: "/folders",
    headers: asCapio(read.token),
    payload: { name: "x", objectName: "folders/x" },
  });
  assert.equal(write.statusCode, 403);
  const upload = await app.inject({
    method: "GET",
    url: "/files/presigned-url?filename=a&extension=png",
    headers: asCapio(read.token),
  });
  assert.equal(upload.statusCode, 403);

  const full = await createKey("emma", "Full key");
  for (const probe of [
    { method: "GET" as const, url: "/capio" },
    { method: "GET" as const, url: "/capio/status" },
    { method: "GET" as const, url: "/api-keys" },
    { method: "PUT" as const, url: "/files/anything/keep", payload: { keep: true } },
  ]) {
    const response = await app.inject({ ...probe, headers: asCapio(full.token) });
    assert.equal(response.statusCode, 403, `${probe.method} ${probe.url} answered ${response.statusCode}`);
  }
});

test("the Capio routes and the keep switch are outside every key scope", () => {
  for (const scope of ["read", "full"]) {
    assert.equal(isRouteAllowed(scope, "GET", "/capio"), false);
    assert.equal(isRouteAllowed(scope, "GET", "/capio/status"), false);
    assert.equal(isRouteAllowed(scope, "PUT", "/files/:id/keep"), false);
  }
  // Capio's own calls stay open to a full key.
  for (const [method, route] of [
    ["GET", "/files/presigned-url"],
    ["POST", "/files"],
    ["POST", "/shares"],
    ["POST", "/shares/:shareId/alias"],
    ["DELETE", "/shares/:id"],
    ["DELETE", "/files/:id"],
  ]) {
    assert.equal(isRouteAllowed("full", method, route), true, `${method} ${route}`);
  }
});

test("a capture lands in the folder Capio with the key name, and the folder is reused", async () => {
  const { token } = await createKey("emma", "MacBook Pro");
  const first = await upload(asCapio(token), "emma", "Screenshot 21.14.png");
  const second = await upload(asCapio(token), "emma", "Screenshot 21.15.png");

  const row = await prisma.file.findUniqueOrThrow({ where: { id: first.id }, include: { folder: true } });
  assert.equal(row.source, "capio");
  assert.equal(row.sourceLabel, "MacBook Pro");
  assert.equal(row.keepAfterLink, false);
  assert.equal(row.folder?.name, "Capio");
  assert.equal(row.folder?.parentId, null);
  assert.equal(second.folderId, first.folderId);
  assert.equal(await prisma.folder.count({ where: { userId: "emma" } }), 1);

  // A named folder is respected.
  const own = await prisma.folder.create({ data: { name: "Work", objectName: "folders/work", userId: "emma" } });
  assert.equal((await upload(asCapio(token), "emma", "named.png", own.id)).folderId, own.id);

  // A folder Capio in the trash does not count: a new one is made.
  await prisma.folder.update({ where: { id: first.folderId! }, data: { deletedAt: new Date() } });
  const third = await upload(asCapio(token), "emma", "after-trash.png");
  assert.notEqual(third.folderId, first.folderId);
  assert.equal((await prisma.folder.findUniqueOrThrow({ where: { id: third.folderId! } })).name, "Capio");
});

test("two captures at the same moment share one new folder", async () => {
  const { token } = await createKey("emma", "MacBook Pro");
  const [a, b] = await Promise.all([upload(asCapio(token), "emma", "a.png"), upload(asCapio(token), "emma", "b.png")]);
  assert.equal(a.folderId, b.folderId);
  assert.equal(await prisma.folder.count({ where: { userId: "emma", name: { startsWith: "Capio" } } }), 1);
});

async function shareWithAlias(token: string, fileId: string, alias: string, days = 7) {
  const created = await app.inject({
    method: "POST",
    url: "/shares",
    headers: asCapio(token),
    payload: { files: [fileId], expiration: new Date(Date.now() + days * 86_400_000).toISOString() },
  });
  assert.equal(created.statusCode, 201, created.body);
  const shareId = created.json().share.id as string;
  const aliased = await app.inject({
    method: "POST",
    url: `/shares/${shareId}/alias`,
    headers: asCapio(token),
    payload: { alias },
  });
  assert.equal(aliased.statusCode, 200, aliased.body);
  return shareId;
}

test("a share Capio makes is labelled for its owner only", async () => {
  const { token } = await createKey("emma", "MacBook Pro");
  const file = await upload(asCapio(token), "emma", "shot.png");
  const shareId = await shareWithAlias(token, file.id, "shot-2114");

  assert.equal((await prisma.share.findUniqueOrThrow({ where: { id: shareId } })).source, "capio");

  const mine = await app.inject({ method: "GET", url: "/shares/me", cookies: await cookies("emma") });
  assert.equal(mine.json().shares[0].source, "capio");

  // A visitor of the link is not told where it came from, nor the name of the key.
  const visitor = await app.inject({ method: "GET", url: "/shares/alias/shot-2114" });
  assert.equal(visitor.statusCode, 200, visitor.body);
  assert.ok(!("source" in visitor.json().share));
  assert.ok(!visitor.body.includes("MacBook Pro"));

  // A share made by hand in the browser has no label.
  const byHand = await app.inject({
    method: "POST",
    url: "/shares",
    cookies: await cookies("emma"),
    payload: { files: [file.id] },
  });
  assert.equal(byHand.statusCode, 201, byHand.body);
  assert.equal((await prisma.share.findUniqueOrThrow({ where: { id: byHand.json().share.id } })).source, null);
});

test("the Capio page lists keys, captures with their newest link, and totals", async () => {
  const { token } = await createKey("emma", "MacBook Pro");
  const empty = await app.inject({ method: "GET", url: "/capio/status", cookies: await cookies("emma") });
  assert.deepEqual(empty.json(), { connected: false, captures: 0 });

  const older = await upload(asCapio(token, { "x-capio-device": "MacBook Pro" }), "emma", "older.png");
  const newer = await upload(asCapio(token), "emma", "newer.mp4");
  await shareWithAlias(token, older.id, "older-link");
  await shareWithAlias(token, newer.id, "newer-link", 3);
  await upload({ authorization: `Bearer ${(await createKey("emma", "Script")).token}` }, "emma", "not-capio.txt");

  const status = await app.inject({ method: "GET", url: "/capio/status", cookies: await cookies("emma") });
  assert.deepEqual(status.json(), { connected: true, captures: 2 });

  const page = await app.inject({ method: "GET", url: "/capio", cookies: await cookies("emma") });
  assert.equal(page.statusCode, 200, page.body);
  const body = page.json();
  assert.equal(body.keys.length, 1);
  assert.equal(body.keys[0].name, "MacBook Pro");
  assert.equal(body.keys[0].version, "0.9.0");
  assert.equal(body.keys[0].device, "MacBook Pro");
  assert.deepEqual(
    body.captures.map((capture: { name: string }) => capture.name),
    ["newer.mp4", "older.png"]
  );
  const [first] = body.captures;
  assert.equal(first.sourceLabel, "MacBook Pro");
  assert.equal(first.size, "2048");
  assert.equal(first.link.alias, "newer-link");
  assert.equal(first.link.hasPassword, false);
  assert.ok(!("password" in first.link));
  assert.deepEqual(body.totals, { count: 2, bytes: "4096", openLinks: 2 });

  const limited = await app.inject({ method: "GET", url: "/capio?limit=1", cookies: await cookies("emma") });
  assert.equal(limited.json().captures.length, 1);
  assert.equal(limited.json().totals.count, 2);

  // Someone else sees nothing of it.
  const other = await app.inject({ method: "GET", url: "/capio", cookies: await cookies("olaf") });
  assert.deepEqual(other.json(), { keys: [], captures: [], totals: { count: 0, bytes: "0", openLinks: 0 } });
  assert.equal((await app.inject({ method: "GET", url: "/capio" })).statusCode, 401);
});

test("keep after the link ends: Capio's delete is answered and the file stays", async () => {
  const { token } = await createKey("emma", "MacBook Pro");
  const kept = await upload(asCapio(token), "emma", "kept.png");
  const shareId = await shareWithAlias(token, kept.id, "kept-link");

  const keep = await app.inject({
    method: "PUT",
    url: `/files/${kept.id}/keep`,
    cookies: await cookies("emma"),
    payload: { keep: true },
  });
  assert.equal(keep.statusCode, 200, keep.body);
  assert.deepEqual(keep.json(), { file: { id: kept.id, keepAfterLink: true } });

  // What Capio does after seven days.
  const endShare = await app.inject({ method: "DELETE", url: `/shares/${shareId}`, headers: asCapio(token) });
  assert.equal(endShare.statusCode, 200, endShare.body);
  const endFile = await app.inject({ method: "DELETE", url: `/files/${kept.id}`, headers: asCapio(token) });
  assert.equal(endFile.statusCode, 200, endFile.body);
  assert.equal((await prisma.file.findUniqueOrThrow({ where: { id: kept.id } })).deletedAt, null);

  // Any key is answered the same way; the owner in the browser deletes it as always.
  const script = await createKey("emma", "Script");
  const again = await app.inject({
    method: "DELETE",
    url: `/files/${kept.id}`,
    headers: { authorization: `Bearer ${script.token}` },
  });
  assert.equal(again.statusCode, 200);
  assert.equal((await prisma.file.findUniqueOrThrow({ where: { id: kept.id } })).deletedAt, null);

  const byOwner = await app.inject({ method: "DELETE", url: `/files/${kept.id}`, cookies: await cookies("emma") });
  assert.equal(byOwner.statusCode, 200);
  assert.ok((await prisma.file.findUniqueOrThrow({ where: { id: kept.id } })).deletedAt);
});

test("without keep, Capio's delete moves the capture to the trash", async () => {
  const { token } = await createKey("emma", "MacBook Pro");
  const file = await upload(asCapio(token), "emma", "gone.png");
  const response = await app.inject({ method: "DELETE", url: `/files/${file.id}`, headers: asCapio(token) });
  assert.equal(response.statusCode, 200);
  assert.ok((await prisma.file.findUniqueOrThrow({ where: { id: file.id } })).deletedAt);
});

test("keep is only for the owner's own files from Capio", async () => {
  const { token } = await createKey("emma", "MacBook Pro");
  const capture = await upload(asCapio(token), "emma", "capture.png");
  const byHand = await upload({ authorization: `Bearer ${token}` }, "emma", "by-hand.png");

  const notCapio = await app.inject({
    method: "PUT",
    url: `/files/${byHand.id}/keep`,
    cookies: await cookies("emma"),
    payload: { keep: true },
  });
  assert.equal(notCapio.statusCode, 400);

  const notYours = await app.inject({
    method: "PUT",
    url: `/files/${capture.id}/keep`,
    cookies: await cookies("olaf"),
    payload: { keep: true },
  });
  assert.equal(notYours.statusCode, 404);
  const badBody = await app.inject({
    method: "PUT",
    url: `/files/${capture.id}/keep`,
    cookies: await cookies("emma"),
    payload: { keep: "yes" },
  });
  assert.equal(badBody.statusCode, 400);
  assert.equal((await prisma.file.findUniqueOrThrow({ where: { id: capture.id } })).keepAfterLink, false);

  const listed = await app.inject({ method: "GET", url: "/files", cookies: await cookies("emma") });
  const fields = listed.json().files.find((file: { id: string }) => file.id === capture.id);
  assert.equal(fields.source, "capio");
  assert.equal(fields.sourceLabel, "MacBook Pro");
  assert.equal(fields.keepAfterLink, false);
});

test("the delete rule itself", () => {
  assert.equal(keepsOnDelete({ keepAfterLink: true }, true), true);
  assert.equal(keepsOnDelete({ keepAfterLink: true }, false), false);
  assert.equal(keepsOnDelete({ keepAfterLink: false }, true), false);
  assert.equal(keepsOnDelete({ keepAfterLink: false }, false), false);
});
