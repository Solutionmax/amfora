import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";

import { useTestDatabase } from "../../../test-support/test-db";

Object.assign(process.env, {
  ENABLE_S3: "true",
  S3_ENDPOINT: "127.0.0.1",
  S3_PORT: "1",
  S3_USE_SSL: "false",
  S3_REGION: "us-east-1",
  S3_ACCESS_KEY: "test",
  S3_SECRET_KEY: "test-secret",
  S3_BUCKET_NAME: "test",
  S3_FORCE_PATH_STYLE: "true",
});
const database = useTestDatabase();
const MB = 1024 * 1024;
let prisma: typeof import("../../shared/prisma").prisma;
let endOversizedUploads: typeof import("./cleanup").endOversizedUploads;
let sweep: typeof import("./cleanup").sweepStorageCleanup;
/** What storage holds of each upload in progress: the sizes of its parts. */
const parts = new Map<string, number[]>();
let listFails = false;

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  ({ endOversizedUploads, sweepStorageCleanup: sweep } = await import("./cleanup"));
  const { s3Client } = await import("../../config/storage.config");
  (s3Client as any).send = async (command: any) => {
    const { input } = command;
    const kind = command.constructor.name;
    if (kind === "ListPartsCommand") {
      if (listFails) throw Object.assign(new Error("Access Denied"), { name: "AccessDenied" });
      const held = parts.get(input.UploadId);
      if (!held) throw Object.assign(new Error("gone"), { name: "NoSuchUpload" });
      // One part per page, so that the reader has to follow the marker.
      const at = Number(input.PartNumberMarker ?? 0);
      return {
        Parts: held.slice(at, at + 1).map((Size, i) => ({ PartNumber: at + i + 1, Size })),
        IsTruncated: at + 1 < held.length,
        NextPartNumberMarker: String(at + 1),
      };
    }
    if (kind === "AbortMultipartUploadCommand") {
      if (!parts.delete(input.UploadId)) throw Object.assign(new Error("gone"), { name: "NoSuchUpload" });
      return {};
    }
    if (kind === "DeleteObjectCommand") return {};
    throw new Error(`Unexpected S3 command ${kind}`);
  };
  await prisma.user.create({
    data: {
      id: "owner",
      firstName: "Owner",
      lastName: "Test",
      username: "owner",
      email: "owner@example.test",
      storageLimitBytes: BigInt(50 * MB),
    },
  });
  await prisma.reverseShare.create({ data: { id: "link", name: "Send us files", creatorId: "owner" } });
});
beforeEach(async () => {
  parts.clear();
  listFails = false;
  await prisma.uploadReservation.deleteMany();
  await prisma.reverseUpload.deleteMany();
  await prisma.storageDeletion.deleteMany();
});
after(async () => {
  await prisma?.$disconnect();
  database.cleanup();
});

const later = () => new Date(Date.now() + 3600000);
async function upload(uploadId: string, declared: number, held: number[]) {
  parts.set(uploadId, held);
  await prisma.uploadReservation.create({
    data: { objectName: `owner/${uploadId}`, ownerId: "owner", size: BigInt(declared), uploadId, expiresAt: later() },
  });
}
const running = async () => (await prisma.uploadReservation.findMany()).map((r) => r.uploadId);

test("an upload in progress that holds more than the declared size is ended", async () => {
  await upload("too-much", 12 * MB, [5 * MB, 5 * MB, 5 * MB]);
  await endOversizedUploads(new Date());
  await sweep(new Date());
  assert.deepEqual(await running(), []);
  assert.equal(parts.has("too-much"), false, "the parts are gone from storage");
  assert.equal(await prisma.storageDeletion.count(), 1, "and stay refused until the grant has run out");
});

test("an upload within its size, up to the last byte, goes on", async () => {
  await upload("exact", 12 * MB, [5 * MB, 5 * MB, 2 * MB]);
  await upload("halfway", 12 * MB, [5 * MB]);
  await endOversizedUploads(new Date());
  await sweep(new Date());
  assert.deepEqual((await running()).sort(), ["exact", "halfway"]);
});

test("a visitor of a receive link loses the grant with the upload", async () => {
  await upload("visitor", MB, [5 * MB]);
  await prisma.reverseUpload.create({
    data: {
      objectName: "owner/visitor",
      filename: "a.bin",
      size: BigInt(MB),
      reverseShareId: "link",
      uploadId: "visitor",
      expiresAt: later(),
    },
  });
  await endOversizedUploads(new Date());
  assert.equal(await prisma.reverseUpload.count(), 0);
  assert.deepEqual(await running(), []);
});

test("an upload without a size is held to the storage limit of its owner", async () => {
  await upload("no-size", 0, [40 * MB]);
  await upload("no-size-too-much", 0, [40 * MB, 11 * MB]);
  await endOversizedUploads(new Date());
  assert.deepEqual(await running(), ["no-size"]);
});

test("an upload without a size goes on when there is no limit at all", async () => {
  await prisma.user.update({ where: { id: "owner" }, data: { storageLimitBytes: null } });
  await prisma.appConfig.upsert({
    where: { key: "maxTotalStoragePerUser" },
    create: { key: "maxTotalStoragePerUser", value: "0", type: "bigint", group: "storage" },
    update: { value: "0" },
  });
  await upload("no-size", 0, [40 * MB]);
  await endOversizedUploads(new Date());
  assert.deepEqual(await running(), ["no-size"]);
  await prisma.user.update({ where: { id: "owner" }, data: { storageLimitBytes: BigInt(50 * MB) } });
});

test("an upload that was just completed, is still being made or cannot be checked is left alone", async () => {
  await upload("completed", MB, [5 * MB]);
  parts.delete("completed");
  await prisma.uploadReservation.create({
    data: { objectName: "owner/pending", ownerId: "owner", size: 1n, uploadId: "pending", expiresAt: later() },
  });
  await prisma.uploadReservation.create({
    data: { objectName: "owner/single", ownerId: "owner", size: 1n, expiresAt: later() },
  });
  await endOversizedUploads(new Date());
  assert.equal(await prisma.uploadReservation.count(), 3);
  await upload("refused", MB, [5 * MB]);
  listFails = true;
  await endOversizedUploads(new Date());
  assert.equal(await prisma.uploadReservation.count(), 4);
});
