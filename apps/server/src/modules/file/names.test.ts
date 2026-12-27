import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";
import { nameProblem } from "../../shared/item-name";

// One rule for names, and no two items with the same name in one place.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
let FileService: typeof import("./service").FileService;
let receive: import("../reverse-share/service").ReverseShareService;
const original: Record<string, unknown> = {};
const STUBS = ["getObjectSize", "copyObject", "deleteObject", "getPresignedPutUrl", "createMultipartUpload"] as const;

const LONG = `${"é".repeat(251)}.txt`;
const BAD = ["", "   ", ".", "..", "a/b.txt", "a\\b.txt", "a\nb.txt", "a\u0000.txt", `${"a".repeat(252)}.txt`];

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  ({ FileService } = await import("./service"));
  for (const name of STUBS) original[name] = FileService.prototype[name];
  Object.assign(FileService.prototype, {
    getObjectSize: async () => 3,
    copyObject: async () => undefined,
    deleteObject: async () => undefined,
    getPresignedPutUrl: async (name: string) => `https://storage.example.test/${name}`,
    createMultipartUpload: async () => "upload-id",
  });
  const { ReverseShareService } = await import("../reverse-share/service");
  receive = new ReverseShareService();
  app = await routeApp();
});

beforeEach(async () => {
  await prisma.user.deleteMany();
  await prisma.user.create({
    data: { id: "owner", firstName: "O", lastName: "T", username: "owner", email: "owner@example.test" },
  });
});

after(async () => {
  Object.assign(FileService.prototype, original);
  for (const session of (receive as any).uploadSessions.values()) clearTimeout(session.timeout);
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

type Method = "GET" | "POST" | "PUT" | "PATCH";
const call = async (method: Method, url: string, payload?: object) =>
  app.inject({
    method,
    url,
    payload,
    cookies: { token: await testSession(app, { userId: "owner", isAdmin: false }) },
  });

let count = 0;
const makeFile = (name: string, folderId: string | null = null) =>
  prisma.file.create({
    data: { name, extension: "txt", size: 3n, objectName: `owner/${(count += 1)}`, userId: "owner", folderId },
  });
const makeFolder = (name: string, parentId: string | null = null) =>
  prisma.folder.create({ data: { name, objectName: `folders/${(count += 1)}`, userId: "owner", parentId } });
const register = (name: string, folderId?: string) =>
  call("POST", "/files", { name, extension: "txt", size: 3, objectName: `owner/up-${(count += 1)}`, folderId });
const namesIn = async (folderId: string | null) =>
  (await prisma.file.findMany({ where: { folderId }, select: { name: true } })).map((file) => file.name).sort();

test("the rule takes ordinary names and refuses what would be more than one part of a path", () => {
  for (const name of ["a.txt", "Übersicht März (1).pdf", ".env", "README", "a: b?.txt", "日本語.txt", LONG, "…"]) {
    assert.equal(nameProblem(name), null, name);
  }
  for (const name of BAD) assert.notEqual(nameProblem(name), null, JSON.stringify(name));
});

test("a bad name is refused wherever a name is given, before any byte is sent", async () => {
  const file = await makeFile("fine.txt");
  const folder = await makeFolder("Fine");
  for (const name of BAD) {
    const upload = { extension: "txt", size: 3 };
    const answers = [
      await call("POST", "/files", { ...upload, name, objectName: "owner/x" }),
      await call("POST", "/files/check", { ...upload, name, objectName: "owner/x" }),
      await call("GET", `/files/presigned-url?filename=${encodeURIComponent(name)}&extension=txt&size=3`),
      await call("POST", "/files/multipart/create", { ...upload, filename: name }),
      await call("PATCH", `/files/${file.id}`, { name }),
      await call("POST", "/folders", { name, objectName: "folders/x" }),
      await call("POST", "/folders/check", { name, objectName: "folders/x" }),
      await call("PATCH", `/folders/${folder.id}`, { name }),
    ];
    assert.deepEqual(
      answers.map((answer) => answer.statusCode),
      answers.map(() => 400),
      JSON.stringify(name)
    );
  }
  assert.deepEqual(await namesIn(null), ["fine.txt"]);
  assert.match((await call("PATCH", `/files/${file.id}`, { name: "a/b" })).json().error, /slash/);
});

test("long names, accents and spaces come through unchanged", async () => {
  for (const name of [LONG, "Résumé été 2026 (déf).txt", "日本語 ファイル.txt"]) {
    const res = await register(name);
    assert.equal(res.statusCode, 201, res.body);
    assert.equal(res.json().file.name, name);
  }
  // Storage takes 255 bytes for one part of a name; this file name has 506.
  const grant = await call("GET", `/files/presigned-url?filename=${encodeURIComponent(LONG)}&extension=txt&size=3`);
  assert.equal(grant.statusCode, 200, grant.body);
  for (const part of (grant.json().objectName as string).split("/")) assert.ok(Buffer.byteLength(part) <= 255);
});

test("a number behind a long name still fits", async () => {
  await register(LONG);
  const second = (await register(LONG)).json().file.name as string;
  assert.ok(second.length <= 255, `${second.length}`);
  assert.ok(second.endsWith(" (1).txt"), second);
});

test("moving a file or folder to where its name is taken gives it a free name", async () => {
  const target = await makeFolder("Target");
  await makeFile("a.txt", target.id);
  const file = await makeFile("a.txt");
  const moved = await call("PUT", `/files/${file.id}/move`, { folderId: target.id });
  assert.equal(moved.json().file.name, "a (1).txt");
  assert.deepEqual(await namesIn(target.id), ["a (1).txt", "a.txt"]);

  await makeFolder("Inner", target.id);
  const inner = await makeFolder("Inner");
  const movedFolder = await call("PUT", `/folders/${inner.id}/move`, { parentId: target.id });
  assert.equal(movedFolder.json().folder.name, "Inner (1)");

  const same = await call("PUT", `/files/${file.id}/move`, { folderId: target.id });
  assert.equal(same.json().file.name, "a (1).txt", "a move to the place it is in changes nothing");
});

test("two moves at the same time do not end with the same name", async () => {
  const target = await makeFolder("Target");
  const files = [];
  for (const place of ["One", "Two", "Three"]) files.push(await makeFile("b.txt", (await makeFolder(place)).id));
  const answers = await Promise.all(
    files.map((file) => call("PUT", `/files/${file.id}/move`, { folderId: target.id }))
  );
  assert.deepEqual(
    answers.map((answer) => answer.statusCode),
    [200, 200, 200]
  );
  assert.deepEqual(await namesIn(target.id), ["b (1).txt", "b (2).txt", "b.txt"]);
});

test("two folders moved into each other at the same time do not both go", async () => {
  const [a, b] = [await makeFolder("A"), await makeFolder("B")];
  const answers = await Promise.all([
    call("PUT", `/folders/${a.id}/move`, { parentId: b.id }),
    call("PUT", `/folders/${b.id}/move`, { parentId: a.id }),
  ]);
  assert.deepEqual(answers.map((answer) => answer.statusCode).sort(), [200, 400]);
  assert.equal(await prisma.folder.count({ where: { parentId: null } }), 1);
});

test("a rename keeps the extension field in step", async () => {
  const file = await makeFile("notes.txt");
  const renamed = (await call("PATCH", `/files/${file.id}`, { name: "notes.MD" })).json().file;
  assert.equal(renamed.name, "notes.MD");
  assert.equal(renamed.extension, "MD");
});

test("an item from before this rule stays listed, can change, move, and gets a good name", async () => {
  const file = await makeFile("old/name\\here.txt");
  const folder = await makeFolder("..");
  const target = await makeFolder("Target");
  assert.ok((await call("GET", "/files")).json().files.some((entry: { id: string }) => entry.id === file.id));

  const described = await call("PATCH", `/files/${file.id}`, { name: file.name, description: "still here" });
  assert.equal(described.statusCode, 200, described.body);
  assert.equal(described.json().file.description, "still here");
  assert.equal((await call("PATCH", `/folders/${folder.id}`, { name: "..", description: "x" })).statusCode, 200);
  assert.equal((await call("PUT", `/files/${file.id}/move`, { folderId: target.id })).json().file.name, file.name);
  assert.equal((await call("PUT", `/folders/${folder.id}/move`, { parentId: target.id })).statusCode, 200);
  assert.equal((await call("PATCH", `/files/${file.id}`, { name: "good.txt" })).json().file.name, "good.txt");
  assert.equal((await call("PATCH", `/folders/${folder.id}`, { name: "Good" })).json().folder.name, "Good");
});

test("received files follow the same rule, and copies get a free name", async () => {
  const link = await receive.createReverseShare({ name: "Inbox" } as never, "owner");
  for (const name of BAD.filter((entry) => entry.trim() !== "")) {
    await assert.rejects(receive.getPresignedUrl(link.id, { filename: name, extension: "txt", size: 3 }), /name/i);
  }

  const send = async (name: string, extension: string) => {
    const { objectName } = await receive.getPresignedUrl(link.id, { filename: name, extension, size: 3 });
    return receive.registerFileUpload(link.id, { name, extension, size: 3, objectName });
  };
  const [first, second] = [await send("photo.jpg", "jpg"), await send("photo.jpg", "jpg")];
  await Promise.all([first, second].map((file) => receive.copyReverseShareFileToUserFiles(file.id, "owner")));
  assert.deepEqual(await namesIn(null), ["photo (1).jpg", "photo.jpg"]);

  await assert.rejects(receive.updateReverseShareFile(first.id, { name: "a/b" }, "owner"), /name/i);
  // The page sends the whole name as the extension of a file that has none.
  const plain = await send("LICENSE", "LICENSE");
  assert.equal((await receive.updateReverseShareFile(plain.id, { name: "TERMS" }, "owner")).name, "TERMS");
  assert.equal((await receive.updateReverseShareFile(first.id, { name: "beach" }, "owner")).name, "beach.jpg");
  const long = "n".repeat(200);
  await assert.doesNotReject(
    receive.getPresignedUrl(link.id, { filename: `${long}.${long}`, extension: long, size: 3 })
  );
});
