import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { useTestDatabase } from "../../../test-support/test-db";

Object.assign(process.env, {
  ENABLE_S3: "true",
  S3_ENDPOINT: "storage.test",
  S3_USE_SSL: "true",
  S3_REGION: "us-east-1",
  S3_ACCESS_KEY: "test",
  S3_SECRET_KEY: "test-secret",
  S3_BUCKET_NAME: "files",
  S3_FORCE_PATH_STYLE: "true",
});
const database = useTestDatabase();
const MB = 1024 * 1024;
let app: FastifyInstance;

before(async () => {
  app = await routeApp();
  const { prisma } = await import("../../shared/prisma");
  await prisma.user.create({
    data: { id: "owner", firstName: "O", lastName: "T", username: "owner", email: "owner@example.test" },
  });
  await prisma.reverseShare.create({
    data: { id: "link", name: "Send us files", creatorId: "owner", alias: { create: { alias: "drop-here" } } },
  });
  await prisma.reverseUpload.create({
    data: {
      objectName: "pending-reverse/link/one",
      filename: "a.bin",
      size: BigInt(12 * MB),
      reverseShareId: "link",
      uploadId: "upload",
      expiresAt: new Date(Date.now() + 3600000),
    },
  });
});
after(async () => {
  await app?.close();
  database.cleanup();
});

const partUrl = (query: Record<string, string>) =>
  app.inject({
    url: "/reverse-shares/alias/drop-here/multipart/part-url",
    query: { uploadId: "upload", objectName: "pending-reverse/link/one", ...query },
  });

test("a visitor gets each part signed for its length, and no part beyond the size they gave", async () => {
  for (const query of [{ partNumber: "1" }, { partNumber: "3" }]) {
    const answer = await partUrl(query);
    assert.equal(answer.statusCode, 200, answer.body);
    assert.equal(new URL(answer.json().url).searchParams.get("X-Amz-SignedHeaders"), "content-length;host");
  }
  assert.equal((await partUrl({ partNumber: "4" })).statusCode, 400);
});
