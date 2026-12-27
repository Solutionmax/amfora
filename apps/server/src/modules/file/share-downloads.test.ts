import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { useTestDatabase } from "../../../test-support/test-db";

// What the maker of a share gets to see of the files that were taken.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
let FileService: typeof import("./service").FileService;
let downloadsPerShare: typeof import("../share/downloads").downloadsPerShare;
let originalUrl: unknown;
let originalStream: unknown;

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  ({ FileService } = await import("./service"));
  ({ downloadsPerShare } = await import("../share/downloads"));
  originalUrl = FileService.prototype.getPresignedGetUrl;
  originalStream = FileService.prototype.getObjectStream;
  FileService.prototype.getObjectStream = async () => Readable.from("abc");
  FileService.prototype.getPresignedGetUrl = async (name: string) => `https://storage.example.test/${name}`;
  app = await routeApp();
  await prisma.user.create({
    data: { id: "maker", firstName: "M", lastName: "T", username: "maker", email: "maker@example.test" },
  });
  const files = [];
  for (const name of ["one.zip", "two.zip", "beach.png", "paper.pdf"]) {
    const data = { name, extension: name.split(".")[1], size: 3n, objectName: `maker/${name}`, userId: "maker" };
    files.push(await prisma.file.create({ data }));
  }
  await prisma.share.create({
    data: {
      id: "s1",
      creator: { connect: { id: "maker" } },
      security: { create: {} },
      files: { connect: files.map(({ id }) => ({ id })) },
    },
  });
});

after(async () => {
  FileService.prototype.getPresignedGetUrl = originalUrl as never;
  FileService.prototype.getObjectStream = originalStream as never;
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

const take = async (name: string, remoteAddress: string, extra = "") => {
  const res = await app.inject({
    method: "GET",
    url: `/files/download-url?objectName=maker/${name}${extra}`,
    remoteAddress,
  });
  assert.equal(res.statusCode, 200, res.body);
};
const lines = async () =>
  (await prisma.activityEvent.findMany({ where: { action: "share.downloaded" }, orderBy: { createdAt: "asc" } })).map(
    (event) => event.detail
  );
const downloadsOf = async (name: string) =>
  (await prisma.file.findFirstOrThrow({ where: { name }, select: { downloads: true } })).downloads;

test("every file a visitor takes is its own line, the same file again within the hour is not", async () => {
  await take("one.zip", "203.0.113.1");
  await take("two.zip", "203.0.113.1");
  await take("one.zip", "203.0.113.1");
  await take("one.zip", "203.0.113.2");
  assert.deepEqual(await lines(), ["one.zip", "two.zip", "one.zip"]);
  assert.equal((await downloadsPerShare("maker")).get("s1"), 3);
});

test("a look at a picture or document is no download, but a zip cannot be looked at", async () => {
  await take("beach.png", "203.0.113.3", "&preview=1");
  await take("paper.pdf", "203.0.113.3", "&preview=1");
  assert.equal(await downloadsOf("beach.png"), 0);
  assert.equal(await downloadsOf("paper.pdf"), 0);

  const before = await downloadsOf("two.zip");
  await take("two.zip", "203.0.113.3", "&preview=1");
  assert.equal(await downloadsOf("two.zip"), before + 1);
  assert.equal((await lines()).at(-1), "two.zip");
});

test("a private file and the link to it are never kept on the way", async () => {
  for (const url of ["/files/download-url?objectName=maker/beach.png", "/files/download?objectName=maker/beach.png"]) {
    const res = await app.inject({ method: "GET", url, remoteAddress: "203.0.113.4" });
    assert.equal(res.headers["cache-control"], "private, no-store", url);
  }
  const refused = await app.inject({ method: "GET", url: "/files/download?objectName=maker/none.png" });
  assert.equal(refused.headers["cache-control"], "private, no-store");
});
