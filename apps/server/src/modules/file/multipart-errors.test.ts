import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

// A large upload goes in parts. What goes wrong on the side of the uploader is said, with a 4xx.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
let FileService: typeof import("./service").FileService;
const original: Record<string, unknown> = {};
let storageError = "";
let calls = 0;

const STUBS = {
  createMultipartUpload: async () => "upload-id",
  getPresignedPartUrl: async () => "https://storage.example.test/part",
  completeMultipartUpload: async () => {
    if (storageError) throw Object.assign(new Error("storage says no"), { name: storageError });
  },
  abortMultipartUpload: async () => undefined,
  deleteObject: async () => undefined,
};

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  ({ FileService } = await import("./service"));
  for (const name of Object.keys(STUBS)) original[name] = (FileService.prototype as any)[name];
  Object.assign(FileService.prototype, STUBS);
  app = await routeApp();
  for (const id of ["owner", "other"]) {
    await prisma.user.create({
      data: { id, firstName: id, lastName: "T", username: id, email: `${id}@example.test` },
    });
  }
  await prisma.reverseShare.create({
    data: {
      id: "link",
      name: "Inbox",
      creatorId: "owner",
      allowedFileTypes: "zip",
      maxFileSize: 1000n,
      alias: { create: { alias: "inbox" } },
    },
  });
});

after(async () => {
  Object.assign(FileService.prototype, original);
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

beforeEach(async () => {
  storageError = "";
  await prisma.uploadReservation.deleteMany();
  await prisma.reverseUpload.deleteMany();
});

const call = async (base: string, path: string, body: Record<string, unknown>, user?: string) => {
  const isPartUrl = path === "part-url";
  const res = await app.inject({
    method: isPartUrl ? "GET" : "POST",
    url: `${base}/multipart/${path}`,
    ...(isPartUrl ? { query: body as Record<string, string> } : { payload: body }),
    remoteAddress: `203.0.113.${(calls += 1)}`,
    cookies: user ? { token: await testSession(app, { userId: user, isAdmin: false }) } : undefined,
  });
  return { status: res.statusCode, error: res.json().error as string, body: res.json() };
};
const own = (path: string, body: Record<string, unknown>, user = "owner") => call("/files", path, body, user);
const visitor = (path: string, body: Record<string, unknown>) => call("/reverse-shares/alias/inbox", path, body);
const PART = [{ PartNumber: 1, ETag: '"a"' }];

test("own files: what storage refuses is told to the uploader", async () => {
  const { uploadId, objectName } = (await own("create", { filename: "a", extension: "zip", size: 10 })).body;
  for (const [name, reason] of [
    ["InvalidPart", /missing or has changed/],
    ["InvalidPartOrder", /not in order/],
    ["EntityTooSmall", /too small/],
    ["NoSuchUpload", /has ended/],
  ] as const) {
    storageError = name;
    const answer = await own("complete", { uploadId, objectName, parts: PART });
    assert.equal(answer.status, 400, name);
    assert.match(answer.error, reason);
  }
  storageError = "ServiceUnavailable";
  const down = await own("complete", { uploadId, objectName, parts: PART });
  assert.equal(down.status, 500);
  assert.doesNotMatch(down.error, /storage says no/);
  assert.equal((await own("complete", { uploadId, objectName, parts: [] })).status, 400);
});

test("own files: a part address is only given for an own upload that is still going on", async () => {
  const { uploadId, objectName } = (await own("create", { filename: "a", extension: "zip", size: 10 })).body;
  const part = { uploadId, objectName, partNumber: "1" };
  await prisma.uploadReservation.update({
    where: { objectName },
    data: { expiresAt: new Date(Date.now() + 60_000) },
  });
  assert.equal((await own("part-url", part)).status, 200);
  const { expiresAt } = await prisma.uploadReservation.findUniqueOrThrow({ where: { objectName } });
  assert.ok(expiresAt.getTime() > Date.now() + 3_000_000, "an upload that goes on is not ended after an hour");

  assert.equal((await own("part-url", { ...part, uploadId: "another" })).status, 400);
  assert.equal((await own("part-url", part, "other")).status, 403);
  assert.equal((await own("abort", { uploadId, objectName })).status, 200);
  const ended = await own("part-url", part);
  assert.equal(ended.status, 400);
  assert.match(ended.error, /has ended/);
});

test("receive link: a visitor with a large file hears why it is refused", async () => {
  for (const [body, reason] of [
    [{ filename: "a", extension: "exe", size: 10 }, /File type not allowed/],
    [{ filename: "a", extension: "zip", size: 5000 }, /File size exceeds limit/],
    [{ filename: "a/b", extension: "zip", size: 10 }, /slash/],
  ] as const) {
    const answer = await visitor("create", body);
    assert.equal(answer.status, 400);
    assert.match(answer.error, reason);
  }
});

test("receive link: a part, the end or a stop of an upload that is not there is a 400", async () => {
  const { uploadId, objectName } = (await visitor("create", { filename: "a", extension: "zip", size: 10 })).body;
  await prisma.reverseUpload.update({ where: { objectName }, data: { expiresAt: new Date(Date.now() + 60_000) } });
  assert.equal((await visitor("part-url", { uploadId, objectName, partNumber: "1" })).status, 200);
  const { expiresAt } = await prisma.reverseUpload.findUniqueOrThrow({ where: { objectName } });
  assert.ok(expiresAt.getTime() > Date.now() + 3_000_000, "an upload that goes on is not ended after an hour");

  const gone = { uploadId: "another", objectName };
  assert.equal((await visitor("part-url", { ...gone, partNumber: "1" })).status, 400);
  assert.equal((await visitor("complete", { ...gone, parts: PART })).status, 400);
  assert.equal((await visitor("abort", gone)).status, 400);
  storageError = "InvalidPart";
  assert.match((await visitor("complete", { uploadId, objectName, parts: PART })).error, /missing or has changed/);
});
