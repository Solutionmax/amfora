import assert from "node:assert/strict";
import { test } from "node:test";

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

const provider = async () => new (await import("./s3-storage.provider")).S3StorageProvider();
const expiry = async (seconds: number) =>
  new URL(await (await provider()).getPresignedGetUrl("a/b", seconds, "b.txt")).searchParams.get("X-Amz-Expires");

test("a part is signed with its length, so storage refuses a longer or shorter one", async () => {
  const signed = async (length?: number) =>
    new URL(await (await provider()).getPresignedPartUrl("a/b", "upload", 2, 60, length)).searchParams;
  assert.equal((await signed(1234)).get("X-Amz-SignedHeaders"), "content-length;host");
  assert.equal((await signed()).get("X-Amz-SignedHeaders"), "host");
});

test("a link lives as long as asked, whole seconds, at least one and at most the week that S3 allows", async () => {
  assert.equal(await expiry(300), "300");
  assert.equal(await expiry(12.9), "12");
  assert.equal(await expiry(0.2), "1");
  assert.equal(await expiry(-5), "1");
  assert.equal(await expiry(30 * 24 * 3600), "604800");
});
