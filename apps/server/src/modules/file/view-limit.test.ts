import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { after, before, beforeEach, test } from "node:test";
import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

// A view limit is only kept when every address of the share asks for a view that was counted.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
let FileService: typeof import("./service").FileService;
const original: Record<string, unknown> = {};
const linkSeconds: number[] = [];
let picture = "";
let folder = "";
let address = "";
let visitors = 0;

const PICTURE = "maker/beach.png";
const NOTE = "maker/note.txt";

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  ({ FileService } = await import("./service"));
  original.stream = FileService.prototype.getObjectStream;
  original.url = FileService.prototype.getPresignedGetUrl;
  FileService.prototype.getObjectStream = async () => Readable.from("abc");
  FileService.prototype.getPresignedGetUrl = async (name: string, seconds?: number) => {
    linkSeconds.push(seconds ?? 0);
    return `https://storage.example.test/${name}`;
  };
  app = await routeApp();
  await prisma.user.create({
    data: { id: "maker", firstName: "M", lastName: "T", username: "maker", email: "maker@example.test" },
  });
  folder = (await prisma.folder.create({ data: { name: "Trip", objectName: "maker/trip", userId: "maker" } })).id;
  const file = (name: string, extension: string, folderId: string | null = null) =>
    prisma.file.create({
      data: { name, extension, size: 3n, objectName: `maker/${name}`, userId: "maker", folderId },
    });
  picture = (await file("beach.png", "png")).id;
  await file("note.txt", "txt", folder);
});

after(async () => {
  FileService.prototype.getObjectStream = original.stream as never;
  FileService.prototype.getPresignedGetUrl = original.url as never;
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

beforeEach(async () => {
  await prisma.share.deleteMany();
  linkSeconds.length = 0;
  // Each test is another visitor, so the limit per address of one does not reach the next.
  visitors += 1;
  address = `203.0.113.${visitors}`;
});

const share = (security: { maxViews?: number; password?: string }, extra: object = {}) =>
  prisma.share.create({
    data: {
      id: "s1",
      creator: { connect: { id: "maker" } },
      security: { create: { ...security, password: security.password ? bcrypt.hashSync(security.password, 4) : null } },
      files: { connect: { id: picture } },
      folders: { connect: { id: folder } },
      alias: { create: { alias: "beach" } },
      ...extra,
    },
  });

type Cookies = Record<string, string>;
const get = (url: string, cookies: Cookies = {}, headers: Record<string, string> = {}) =>
  app.inject({ method: "GET", url, cookies, headers, remoteAddress: address });

async function openShare(cookies: Cookies = {}, headers: Record<string, string> = {}, url = "/shares/alias/beach") {
  const res = await get(url, cookies, headers);
  const given = Object.fromEntries(res.cookies.map((cookie) => [cookie.name, cookie.value]));
  return { res, cookies: { ...cookies, ...given } };
}

const views = async () => (await prisma.share.findUniqueOrThrow({ where: { id: "s1" } })).views;
const downloads = () => [
  `/files/download-url?objectName=${PICTURE}`,
  `/files/download?objectName=${PICTURE}`,
  `/files/download-url?objectName=${NOTE}`,
  `/files/download?objectName=${NOTE}`,
  `/shares/s1/folders/${folder}/contents`,
  `/shares/s1/folders/${folder}/download`,
];

test("nothing of a share with a view limit is reachable without opening it", async () => {
  await share({ maxViews: 3 });
  for (const url of downloads()) assert.equal((await get(url)).statusCode, 401, url);
  assert.equal((await get(`/embed/${picture}`)).statusCode, 404);
  assert.equal((await get(`/embed/${picture}/info`)).statusCode, 404);
  assert.equal(await views(), 0);
});

test("one counted view gives every file, a second tab and a reload, and is counted once", async () => {
  await share({ maxViews: 2 });
  const first = await openShare();
  assert.equal(first.res.statusCode, 200, first.res.body);
  for (const url of downloads()) assert.equal((await get(url, first.cookies)).statusCode, 200, url);
  assert.equal((await openShare(first.cookies)).res.statusCode, 200);
  assert.equal(await views(), 1);

  const second = await openShare();
  assert.equal(second.res.statusCode, 200);
  assert.equal(await views(), 2);
  // The limit is reached: whoever is in stays in, nobody else comes in.
  assert.equal((await openShare(first.cookies)).res.statusCode, 200);
  assert.equal((await openShare(first.cookies, {}, "/shares/s1")).res.statusCode, 200);
  for (const url of downloads()) assert.equal((await get(url, first.cookies)).statusCode, 200, url);
  assert.equal((await openShare()).res.statusCode, 403);
  assert.equal((await openShare({}, {}, "/shares/s1")).res.statusCode, 403);
  assert.equal(await views(), 2);
});

test("a visitor who comes back hours later on a page that is still open can download", async () => {
  await share({ maxViews: 1 });
  const { res } = await openShare();
  const cookie = res.cookies.find((entry) => entry.name.startsWith("share-access-"));
  assert.ok((cookie?.maxAge ?? 0) >= 4 * 3600, `the view lasts ${cookie?.maxAge} seconds`);
  const again = await openShare({ [cookie!.name]: cookie!.value });
  assert.equal(again.res.statusCode, 200);
  assert.equal(again.res.cookies.length, 0, "a reload does not make the view last longer");
});

test("the page still asks for the password again, and the limit holds with a password", async () => {
  await share({ maxViews: 1, password: "sun" });
  const url = `/files/download-url?objectName=${PICTURE}`;
  assert.equal((await get(`${url}&password=sun`)).statusCode, 401, "the password alone is no counted view");
  const { res, cookies } = await openShare({}, { "x-share-password": "sun" });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal((await get(url, cookies)).statusCode, 200);
  assert.equal((await openShare(cookies)).res.json().error, "Password required");
  assert.equal((await openShare(cookies, { "x-share-password": "sun" })).res.statusCode, 200);
  assert.equal(await views(), 1);
});

test("the maker needs no view for their own files", async () => {
  await share({ maxViews: 1 });
  const token = await testSession(app, { userId: "maker", isAdmin: false });
  for (const url of downloads()) assert.equal((await get(url, { token })).statusCode, 200, url);
  assert.equal(await views(), 0);
});

test("without a limit every visit is counted and files need no visit, as before", async () => {
  await share({});
  for (const url of downloads()) assert.equal((await get(url)).statusCode, 200, url);
  assert.equal((await get(`/embed/${picture}`)).statusCode, 200);
  const { cookies } = await openShare();
  await openShare(cookies);
  assert.equal(await views(), 2);
});

test("wrong passwords are limited on every download address, right ones never", async () => {
  await share({ password: "sun" });
  for (const base of downloads()) {
    const url = `${base}${base.includes("?") ? "&" : "?"}password=`;
    for (let i = 0; i < 15; i++) assert.equal((await get(`${url}sun`)).statusCode, 200, `${url} ${i}`);
  }
  const linkUrl = `/files/download-url?objectName=${PICTURE}`;
  assert.equal(
    (await get(linkUrl, {}, { "x-share-password": "sun" })).statusCode,
    200,
    "in the header, as the page sends it"
  );

  const url = `/files/download?objectName=${PICTURE}&password=`;
  const answers = [];
  for (let i = 0; i < 14; i++) answers.push((await get(`${url}wrong${i}`)).statusCode);
  assert.deepEqual([...new Set(answers)], [401, 429]);
  assert.ok(answers.filter((status) => status === 401).length <= 11);
  assert.equal((await get(`${url}sun`)).statusCode, 429, "a guess is not told to be right");

  await prisma.share.deleteMany();
  await share({ password: "sun" }, { id: "s2" });
  const folderUrl = `/shares/s2/folders/${folder}/contents?password=`;
  const folderAnswers = [];
  for (let i = 0; i < 14; i++) folderAnswers.push((await get(`${folderUrl}wrong${i}`)).statusCode);
  assert.ok(folderAnswers.includes(429), folderAnswers.join(" "));
});

test("a visitor who opened the share is not stopped by somebody else's wrong passwords", async () => {
  await share({ password: "sun" }, { id: "s3" });
  const { cookies } = await openShare({}, { "x-share-password": "sun" });
  const url = `/files/download?objectName=${PICTURE}&password=`;
  for (let i = 0; i < 14; i++) await get(`${url}wrong${i}`);
  assert.equal((await get(`${url}sun`, cookies)).statusCode, 200);
});

test("a download address never outlives the share it was given through", async () => {
  await share({}, { expiration: new Date(Date.now() + 90_000) });
  for (const url of [`/files/download-url?objectName=${PICTURE}`, `/shares/s1/folders/${folder}/download`]) {
    linkSeconds.length = 0;
    const res = await get(url);
    assert.equal(res.statusCode, 200, res.body);
    assert.ok(linkSeconds[0] > 0 && linkSeconds[0] <= 90, `${url} gave ${linkSeconds[0]}`);
    assert.equal(res.json().expiresIn, linkSeconds[0]);
  }
  await prisma.share.update({ where: { id: "s1" }, data: { expiration: null } });
  linkSeconds.length = 0;
  await get(`/files/download-url?objectName=${PICTURE}`);
  assert.equal(linkSeconds[0], 3600);
});
