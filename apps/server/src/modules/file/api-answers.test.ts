import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

// What the API answers to a wrong or a careful question about files, folders and shares.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
let calls = 0;

const file = (id: string, folderId: string | null = null, userId = "owner") => ({
  id,
  name: `${id}.txt`,
  extension: "txt",
  size: 1n,
  objectName: `${userId}/${id}`,
  userId,
  folderId,
});
const folder = (id: string, parentId: string | null = null) => ({
  id,
  name: id,
  objectName: `folder-${id}`,
  userId: "owner",
  parentId,
});

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  app = await routeApp();
  for (const id of ["owner", "other"]) {
    await prisma.user.create({
      data: { id, firstName: id, lastName: "T", username: id, email: `${id}@example.test` },
    });
  }
  for (const data of [folder("top"), folder("sub", "top"), folder("side")]) await prisma.folder.create({ data });
  await prisma.file.createMany({
    data: [file("a"), file("b", "top"), file("c", "sub"), file("d", "side"), file("e"), file("x", null, "other")],
  });
  await prisma.file.create({ data: { ...file("gone"), deletedAt: new Date() } });
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

const call = async (method: string, url: string, body?: unknown, user: string | null = "owner") => {
  const res = await app.inject({
    method: method as "GET",
    url,
    payload: body as object,
    remoteAddress: `203.0.113.${(calls += 1)}`,
    cookies: user ? { token: await testSession(app, { userId: user, isAdmin: false }) } : undefined,
  });
  return { status: res.statusCode, body: res.json() };
};
const ids = (rows: { id: string }[]) => rows.map((row) => row.id).sort();
const newShare = async (extra: object = {}) => call("POST", "/shares", { name: "S", files: ["a"], ...extra });

test("without a session a wrong body is a 401, not a list of what is missing", async () => {
  for (const [method, url] of [
    ["POST", "/files"],
    ["POST", "/folders"],
    ["DELETE", "/shares/unknown"],
  ]) {
    assert.equal((await call(method, url, {}, null)).status, 401, `${method} ${url}`);
  }
});

test("a view limit is a whole number of at least one", async () => {
  const { id } = (await newShare({ maxViews: 3 })).body.share;
  for (const maxViews of [-1, 0, 1.5, 10 ** 12]) {
    assert.equal((await newShare({ maxViews })).status, 400, `create ${maxViews}`);
    const changed = await call("PUT", "/shares", { id, maxViews });
    assert.equal(changed.status, 400, `change ${maxViews}`);
    assert.doesNotMatch(JSON.stringify(changed.body), /prisma/i);
  }
  assert.equal((await call("PUT", "/shares", { id, maxViews: null })).body.share.security.maxViews, null);
});

test("a share that is not there is a 404, one of somebody else a 401", async () => {
  const { id } = (await newShare()).body.share;
  for (const [method, url, body] of [
    ["PUT", "/shares", { id: "unknown", name: "N" }],
    ["DELETE", "/shares/unknown", undefined],
    ["POST", "/shares/unknown/alias", { alias: "some-name" }],
  ] as const) {
    assert.equal((await call(method, url, body)).status, 404, `${method} ${url}`);
  }
  assert.equal((await call("PUT", "/shares", { id, name: "N" }, "other")).status, 401);
  assert.equal((await call("POST", `/shares/${id}/alias`, { alias: "some-name" }, "other")).status, 401);
  assert.equal((await call("DELETE", `/shares/${id}`, undefined, "other")).status, 401);
  assert.equal((await call("DELETE", `/shares/${id}`)).status, 200);
});

test("the check of a file refuses a size that cannot be and tells the free name", async () => {
  const check = (extra: object) =>
    call("POST", "/files/check", { name: "a.txt", extension: "txt", objectName: "owner/new", size: 1, ...extra });
  for (const size of [-1, 1.5]) assert.equal((await check({ size })).status, 400, String(size));
  const taken = await check({});
  assert.equal(taken.status, 201);
  assert.equal(taken.body.suggestedName, "a (1).txt");
  assert.equal((await check({ name: "free.txt" })).body.suggestedName, undefined);
});

test("folders under a parent are only those under that parent", async () => {
  const list = async (query: string) => ids((await call("GET", `/folders${query}`)).body.folders);
  assert.deepEqual(await list(""), ["side", "sub", "top"]);
  assert.deepEqual(await list("?parentId=top"), ["sub"]);
  assert.deepEqual(await list("?parentId=null"), ["side", "sub", "top"]);
  assert.deepEqual(await list("?parentId=null&recursive=false"), ["side", "top"]);
});

test("the file list comes whole, or in pages when a limit is given", async () => {
  const whole = (await call("GET", "/files")).body;
  assert.deepEqual(ids(whole.files), ["a", "b", "c", "d", "e"]);
  assert.equal("nextCursor" in whole, false, "the answer without a limit stays as it was");

  const pages = async (query: string) => {
    const seen: string[][] = [];
    let cursor: string | null = "";
    while (cursor !== null) {
      const page: any = (await call("GET", `/files?limit=2${query}${cursor && `&cursor=${cursor}`}`)).body;
      seen.push(page.files.map((row: { id: string }) => row.id));
      cursor = page.nextCursor;
    }
    return seen;
  };
  assert.deepEqual(await pages(""), [["a", "b"], ["c", "d"], ["e"]]);
  assert.deepEqual(await pages("&folderId=top"), [["b", "c"]]);
  assert.deepEqual(await pages("&recursive=false"), [["a", "e"]]);
  assert.deepEqual(await pages("&folderId=unknown"), [[]]);

  const path = (await call("GET", "/files?limit=9&folderId=top")).body.files.at(-1).relativePath;
  assert.equal(path, "sub/c.txt", "with the same path as in the whole list");
  for (const limit of ["0", "-1", "x", "1001"]) {
    assert.equal((await call("GET", `/files?limit=${limit}`)).status, 400, limit);
  }
});

test("a page of a tree with more folders than one query takes is still the first page", async () => {
  const keys = Array.from({ length: 1100 }, (_, index) => String(index).padStart(4, "0"));
  await prisma.folder.create({ data: folder("wide") });
  await prisma.folder.createMany({ data: keys.map((key) => folder(`w${key}`, "wide")) });
  // The first file is in the last folder.
  await prisma.file.createMany({ data: keys.map((key, index) => file(`z${key}`, `w${keys[1099 - index]}`)) });
  const { body } = await call("GET", "/files?limit=2&folderId=wide");
  assert.deepEqual(
    body.files.map((row: { id: string }) => row.id),
    ["z0000", "z0001"]
  );
  assert.equal(body.nextCursor, "z0001");
});
