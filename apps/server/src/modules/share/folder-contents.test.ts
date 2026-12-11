import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import fastifyCookie from "@fastify/cookie";
import fastifyJwt from "@fastify/jwt";
import fastifyMultipart from "@fastify/multipart";
import { fastify, FastifyInstance } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";

import { useTestDatabase } from "../../../test-support/test-db";

// A share that holds a folder shows what the folder holds now, also files put in it after the share was made.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
const ids = { folder: "", sub: "", attached: "", later: "", nested: "", trashed: "", outside: "" };

const openByAlias = async (alias: string) => {
  const response = await app.inject({ method: "GET", url: `/shares/alias/${alias}` });
  assert.equal(response.statusCode, 200, response.body);
  return response.json().share as {
    files: Array<{ id: string; size: string; folderId: string | null }>;
    folders: Array<{ id: string; parentId: string | null; totalSize: string | null; _count?: { files: number } }>;
  };
};

before(async () => {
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
    data: { id: "maker", firstName: "M", lastName: "T", username: "maker", email: "maker@example.test" },
  });
  const folder = (name: string, parentId: string | null = null) =>
    prisma.folder.create({ data: { name, objectName: `maker/${name}`, userId: "maker", parentId } });
  const file = (name: string, size: bigint, folderId: string | null, extra: object = {}) =>
    prisma.file.create({
      data: { name, extension: "txt", size, objectName: `maker/${name}`, userId: "maker", folderId, ...extra },
    });

  ids.folder = (await folder("Mail test")).id;
  ids.attached = (await file("attached.txt", 100n, ids.folder)).id;
  // The share is made with the folder and the one file it held then, the way the web app makes it.
  const share = await prisma.share.create({
    data: {
      creator: { connect: { id: "maker" } },
      security: { create: {} },
      files: { connect: { id: ids.attached } },
      folders: { connect: { id: ids.folder } },
      alias: { create: { alias: "mail-test" } },
    },
  });
  assert.ok(share.id);

  ids.later = (await file("mail-test.txt", 3640n, ids.folder)).id;
  ids.sub = (await folder("Later sub", ids.folder)).id;
  ids.nested = (await file("nested.txt", 60n, ids.sub)).id;
  ids.trashed = (await file("trashed.txt", 5n, ids.folder, { deletedAt: new Date() })).id;
  ids.outside = (await file("outside.txt", 7n, null)).id;

  await prisma.share.create({
    data: {
      creator: { connect: { id: "maker" } },
      security: { create: {} },
      files: { connect: { id: ids.outside } },
      alias: { create: { alias: "plain-file" } },
    },
  });
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

test("a folder share lists the files the folder holds now, sub folders included, each once", async () => {
  const share = await openByAlias("mail-test");
  const fileIds = share.files.map((file) => file.id).sort();
  assert.deepEqual(fileIds, [ids.attached, ids.later, ids.nested].sort());
  assert.ok(!fileIds.includes(ids.trashed), "a file in the trash is not shown");
  assert.ok(!fileIds.includes(ids.outside), "a file outside the folder is not shown");

  const folderIds = share.folders.map((folder) => folder.id).sort();
  assert.deepEqual(folderIds, [ids.folder, ids.sub].sort());
});

test("the shared folder carries its whole size and live counts", async () => {
  const share = await openByAlias("mail-test");
  const root = share.folders.find((folder) => folder.id === ids.folder);
  assert.equal(root?.totalSize, String(100 + 3640 + 60));
  assert.equal(root?._count?.files, 2);
  const total = share.files.reduce((sum, file) => sum + Number(file.size), 0);
  assert.equal(total, 100 + 3640 + 60);
});

test("a share without folders is shown as it is", async () => {
  const share = await openByAlias("plain-file");
  assert.deepEqual(
    share.files.map((file) => file.id),
    [ids.outside]
  );
  assert.deepEqual(share.folders, []);
});
