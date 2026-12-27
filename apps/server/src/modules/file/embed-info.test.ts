import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { after, before, test } from "node:test";
import fastifyCookie from "@fastify/cookie";
import fastifyJwt from "@fastify/jwt";
import fastifyMultipart from "@fastify/multipart";
import { fastify, FastifyInstance } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";

import { useTestDatabase } from "../../../test-support/test-db";
import { FileService } from "./service";

// The details of an embeddable file, next to the file itself: one may never say more than the other.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
const ids: Record<string, string> = {};

const originalStream = FileService.prototype.getObjectStream;
const originalRange = FileService.prototype.getObjectRange;
const get = (url: string) => app.inject({ method: "GET", url });

async function addFile(key: string, name: string, extension: string, size: number, extra: object = {}) {
  const file = await prisma.file.create({
    data: { name, extension, size: BigInt(size), objectName: `owner/${key}`, userId: "owner", ...extra },
  });
  ids[key] = file.id;
  return file.id;
}

async function addShare(fileKeys: string[], extra: object = {}, security: object = {}) {
  await prisma.share.create({
    data: {
      creator: { connect: { id: "owner" } },
      security: { create: security },
      files: { connect: fileKeys.map((key) => ({ id: ids[key] })) },
      ...extra,
    },
  });
}

before(async () => {
  FileService.prototype.getObjectStream = async () => Readable.from([Buffer.from("bytes")]);
  FileService.prototype.getObjectRange = async (_name, { start, end }) => Readable.from([`${start}-${end}`]);
  ({ prisma } = await import("../../shared/prisma"));
  const { registerRoutes } = await import("../../routes");
  app = fastify({ ignoreTrailingSlash: true });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(fastifyCookie);
  await app.register(fastifyJwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  await app.register(fastifyMultipart);
  registerRoutes(app);
  await app.ready();

  await prisma.user.create({
    data: { id: "owner", firstName: "Owner", lastName: "T", username: "owner", email: "owner@example.test" },
  });

  await addFile("picture", "harbour at dusk.png", "png", 912345);
  await addFile("film", "launch.MP4", "MP4", 18000000);
  await addFile("song", "interview.ogg", "ogg", 2048);
  await addFile("paper", "contract.pdf", "pdf", 4096);
  await addShare(["picture", "film", "song", "paper"]);

  await addFile("trashed", "old.png", "png", 10, { deletedAt: new Date() });
  await addShare(["trashed"]);

  await addFile("unshared", "private.png", "png", 10);
  await addFile("locked", "locked.png", "png", 10);
  await addShare(["locked"], {}, { password: "hashed" });
  await addFile("expired", "expired.png", "png", 10);
  await addShare(["expired"], { expiration: new Date(Date.now() - 60_000) });
  await addFile("usedUp", "used-up.png", "png", 10);
  await addShare(["usedUp"], { views: 3 }, { maxViews: 3 });
});

after(async () => {
  FileService.prototype.getObjectStream = originalStream;
  FileService.prototype.getObjectRange = originalRange;
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

test("a file anybody may embed gives its name, size, kind and how long it stays public, and nothing else", async () => {
  const response = await get(`/embed/${ids.picture}/info`);

  assert.equal(response.statusCode, 200);
  const { sharedAt, ...rest } = response.json();
  // The share in this test has no end date, so the file stays public for good.
  assert.deepEqual(rest, { name: "harbour at dusk.png", size: 912345, kind: "image", expiresAt: null });
  assert.ok(Number.isFinite(Date.parse(sharedAt)));
  assert.equal(response.headers["cache-control"], "no-store");
});

test("video and sound are named as such", async () => {
  const facts = async (id: string) => {
    const { name, size, kind } = (await get(`/embed/${id}/info`)).json();
    return { name, size, kind };
  };
  assert.deepEqual(await facts(ids.film), { name: "launch.MP4", size: 18000000, kind: "video" });
  assert.deepEqual(await facts(ids.song), { name: "interview.ogg", size: 2048, kind: "audio" });
});

test("a file that does not exist, or sits in the trash, is not found", async () => {
  for (const id of ["no-such-file", ids.trashed]) {
    const response = await get(`/embed/${id}/info`);

    assert.equal(response.statusCode, 404, id);
    assert.deepEqual(response.json(), { error: "File not found." }, id);
  }
});

test("a file that may not be embedded is not found, and its name is not given away", async () => {
  for (const key of ["unshared", "locked", "expired", "usedUp"]) {
    const response = await get(`/embed/${ids[key]}/info`);

    assert.equal(response.statusCode, 404, key);
    assert.deepEqual(response.json(), { error: "File not found." }, key);
    assert.ok(!response.body.includes(".png"), `${key} leaked its name`);
  }
});

test("a file that is not media is refused, as it is for the file itself", async () => {
  const response = await get(`/embed/${ids.paper}/info`);

  assert.equal(response.statusCode, 403);
  assert.ok(!response.body.includes("contract"), "the name of a refused file is not given away");
});

test("the details and the file itself always give the same answer", async () => {
  for (const key of Object.keys(ids)) {
    const file = await get(`/embed/${ids[key]}`);
    const info = await get(`/embed/${ids[key]}/info`);

    assert.equal(info.statusCode, file.statusCode, key);
    if (file.statusCode !== 200) assert.equal(info.body, file.body, key);
  }
});

test("a player can skip through a video: it gets the piece it asks for", async () => {
  const piece = (range: string) => app.inject({ method: "GET", url: `/embed/${ids.film}`, headers: { range } });

  const middle = await piece("bytes=9000000-9000999");
  assert.equal(middle.statusCode, 206);
  assert.equal(middle.body, "9000000-9000999");
  assert.equal(middle.headers["content-range"], "bytes 9000000-9000999/18000000");
  assert.equal(middle.headers["content-length"], "1000");
  assert.equal(middle.headers["content-type"], "video/mp4");
  assert.equal((await piece("bytes=17999000-")).headers["content-range"], "bytes 17999000-17999999/18000000");

  const behind = await piece("bytes=18000000-");
  assert.equal(behind.statusCode, 416);
  assert.equal(behind.headers["content-range"], "bytes */18000000");
  assert.equal(behind.headers["cache-control"], undefined);
  assert.equal((await get(`/embed/${ids.film}`)).headers["accept-ranges"], "bytes");
});

test("an embed is not kept by a browser or proxy after the share has ended", async () => {
  await addFile("brief", "brief.png", "png", 10);
  await addShare(["brief"], { expiration: new Date(Date.now() + 60_000) });
  const header = (await get(`/embed/${ids.brief}`)).headers["cache-control"] as string;
  const seconds = Number(/^public, max-age=(\d+)$/.exec(header)?.[1]);
  assert.ok(seconds > 0 && seconds <= 60, header);
});

test("the file itself goes out with its type, size and name", async () => {
  const response = await get(`/embed/${ids.picture}`);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body, "bytes");
  assert.equal(response.headers["content-type"], "image/png");
  assert.equal(response.headers["content-length"], "912345");
  assert.equal(response.headers["cache-control"], "public, max-age=300");
  assert.equal(
    response.headers["content-disposition"],
    `inline; filename="${encodeURIComponent("harbour at dusk.png")}"`
  );
});
