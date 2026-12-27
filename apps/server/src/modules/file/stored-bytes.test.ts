import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { hasStoreImage, startStore } from "../../../test-support/real-store";
import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

// With a real store: what a signed link opens, and what is left on disk after an upload or a file ends.
const skip = !hasStoreImage;
const database = skip ? null : useTestDatabase();
const HOUR = 3_600_000;

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
let store: Awaited<ReturnType<typeof startStore>>;
let sweep: typeof import("../storage/cleanup").sweepStorageCleanup;
let cookies: Record<string, string>;

before(async () => {
  if (skip) return;
  store = await startStore();
  ({ prisma } = await import("../../shared/prisma"));
  ({ sweepStorageCleanup: sweep } = await import("../storage/cleanup"));
  app = await routeApp();
  await prisma.user.create({
    data: { id: "owner", firstName: "O", lastName: "T", username: "owner", email: "owner@example.test" },
  });
  cookies = { token: await testSession(app, { userId: "owner", isAdmin: false }) };
});

after(async () => {
  if (skip) return;
  await app?.close();
  await prisma?.$disconnect();
  store?.stop();
  database?.cleanup();
});

const call = async (method: string, url: string, payload?: object) => {
  const res = await app.inject({ method: method as "GET", url, payload, cookies });
  assert.ok(res.statusCode < 300, `${method} ${url}: ${res.statusCode} ${res.body}`);
  return res.json();
};
/** The way the page uploads: ask for an address, send the bytes there, register the file. */
async function upload(name: string, body: string, options: { type?: string; folderId?: string } = {}) {
  const dot = name.lastIndexOf(".");
  const query = new URLSearchParams({
    filename: name.slice(0, dot),
    extension: name.slice(dot + 1),
    size: String(Buffer.byteLength(body)),
  });
  const { url, objectName } = await call("GET", `/files/presigned-url?${query}`);
  // A Buffer, so that fetch adds no content type of its own.
  const headers = options.type ? { "Content-Type": options.type } : undefined;
  const sent = await fetch(url, { method: "PUT", body: Buffer.from(body), headers });
  assert.equal(sent.status, 200, await sent.text());
  const size = Buffer.byteLength(body);
  const extension = name.slice(dot + 1);
  return (await call("POST", "/files", { name, extension, size, objectName, folderId: options.folderId })).file;
}
const linkOf = async (file: { objectName: string }) =>
  (await call("GET", `/files/download-url?objectName=${encodeURIComponent(file.objectName)}`)).url as string;

test("a file goes out as what its name says, whatever type it was sent with", { skip }, async () => {
  for (const [name, type, expected] of [
    ["page.html", "image/png", /^text\/html/],
    ["picture.png", "text/html", /^image\/png/],
    ["Übersicht März 2026 (één).pdf", undefined, /^application\/pdf/],
    ["thing.unknownkind", "text/html", /^application\/octet-stream/],
  ] as const) {
    const answer = await fetch(await linkOf(await upload(name, `bytes of ${name}`, { type })));
    assert.equal(answer.status, 200);
    assert.equal(await answer.text(), `bytes of ${name}`);
    assert.match(answer.headers.get("content-type") ?? "", expected, name);
    const disposition = answer.headers.get("content-disposition") ?? "";
    assert.match(disposition, /^attachment/, "it is saved, not opened as a page of the store");
    assert.ok(decodeURIComponent(disposition).includes(name), disposition);
  }
});

test("a signed link opens one object, to read, until it ends", { skip }, async () => {
  const [mine, other] = [await upload("mine.txt", "mine"), await upload("other.txt", "other")];
  const url = await linkOf(mine);
  assert.equal(await (await fetch(url)).text(), "mine");

  const elsewhere = url.replace(mine.objectName, other.objectName);
  assert.notEqual(elsewhere, url);
  assert.equal((await fetch(elsewhere)).status, 403, "not another object");
  assert.equal(
    (await fetch(new URL("?list-type=2", new URL(url).origin + "/stored-bytes"))).status,
    403,
    "not the list"
  );
  assert.equal((await fetch(new URL(url).origin + new URL(url).pathname)).status, 403, "not without the signature");
  assert.equal((await fetch(url, { method: "PUT", body: "changed" })).status, 403, "not to write");
  assert.equal((await fetch(url, { method: "DELETE" })).status, 403, "not to delete");
  const longer = new URL(url);
  longer.searchParams.set("X-Amz-Expires", "604800");
  assert.equal((await fetch(longer)).status, 403, "its time cannot be changed");

  const { FileService } = await import("./service");
  const short = await new FileService().getPresignedGetUrl(mine.objectName, 1, "mine.txt");
  await new Promise((resolve) => setTimeout(resolve, 2500));
  assert.equal((await fetch(short)).status, 403, "not after its time");
  assert.equal(await (await fetch(url)).text(), "mine", "the file itself is untouched");
});

test("an upload that is broken off leaves nothing behind once its time is over", { skip }, async () => {
  await sweep(new Date(Date.now() + 2 * HOUR));
  const live = await prisma.file.count();
  const before = store.filesOnDisk();
  assert.equal(before.length, live, "one small file on disk for each file in the list");
  const query = "filename=half&extension=bin&size=6000000";
  const single = await call("GET", `/files/presigned-url?${query}`);
  assert.equal((await fetch(single.url, { method: "PUT", body: Buffer.alloc(6_000_000) })).status, 200);

  const parts = await call("POST", "/files/multipart/create", { filename: "half", extension: "bin", size: 6_000_000 });
  const part = new URLSearchParams({ uploadId: parts.uploadId, objectName: parts.objectName, partNumber: "1" });
  const { url } = await call("GET", `/files/multipart/part-url?${part}`);
  assert.equal((await fetch(url, { method: "PUT", body: Buffer.alloc(5 * 1024 * 1024) })).status, 200);

  // The browser is closed here: no register, no complete, no abort.
  await sweep(new Date());
  assert.ok(store.filesOnDisk().length > before.length, "an upload that may still go on is left alone");
  assert.equal(await prisma.uploadReservation.count(), 2);

  await sweep(new Date(Date.now() + 2 * HOUR));
  assert.deepEqual(store.filesOnDisk(), before);
  assert.equal(await prisma.uploadReservation.count(), 0, "its room is free again");
  const late = await fetch(url, { method: "PUT", body: Buffer.alloc(5) });
  assert.equal(late.status, 404, "a part that comes later has no upload to go to");
});

test("nothing is left on disk after the final deletion", { skip }, async () => {
  const live = (await call("GET", "/files")).files as { id: string }[];
  const { folder } = await call("POST", "/folders", { name: "Map", objectName: "owner/map" });
  await upload("in a folder.txt", "one", { folderId: folder.id });
  // Larger than what the store keeps inside its own index file.
  await upload("large.bin", "x".repeat(2_000_000), { folderId: folder.id });

  for (const { id } of live) await call("DELETE", `/files/${id}`);
  await call("DELETE", `/folders/${folder.id}`);
  assert.ok(store.filesOnDisk().length > 0, "the trash can still give them back");

  for (const { kind, id } of (await call("GET", "/trash")).items) await call("DELETE", `/trash/${kind}/${id}`);
  await sweep(new Date(Date.now() + 2 * HOUR));
  assert.deepEqual(store.filesOnDisk(), []);
  assert.equal(await prisma.file.count(), 0);
  assert.equal(await prisma.storageDeletion.count(), 0);
});
