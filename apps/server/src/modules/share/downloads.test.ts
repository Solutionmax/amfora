import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import fastifyCookie from "@fastify/cookie";
import fastifyJwt from "@fastify/jwt";
import fastifyMultipart from "@fastify/multipart";
import { fastify, FastifyInstance } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";

import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;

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

  for (const id of ["alice", "bob"]) {
    await prisma.user.create({
      data: { id, firstName: id, lastName: "Test", username: id, email: `${id}@example.test` },
    });
  }
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

async function makeShare(name: string, creatorId: string): Promise<string> {
  const security = await prisma.shareSecurity.create({ data: {} });
  const share = await prisma.share.create({ data: { name, creatorId, securityId: security.id } });
  return share.id;
}

async function logLines(action: string, ownerId: string, subjectId: string, times: number) {
  for (let i = 0; i < times; i++) {
    await prisma.activityEvent.create({
      data: { kind: action.split(".")[0], action, ownerId, subjectId, subject: "a share", detail: `file ${i}.pdf` },
    });
  }
}

test("the list of your shares says how many downloads the activity log holds for each", async () => {
  const report = await makeShare("Q4 report", "alice");
  const photos = await makeShare("Holiday photos", "alice");
  const quiet = await makeShare("Nobody came", "alice");
  const bobs = await makeShare("Bob's share", "bob");

  await logLines("share.downloaded", "alice", report, 3);
  await logLines("share.downloaded", "alice", photos, 1);
  // Opening a share is not a download, and someone else's downloads are not yours.
  await logLines("share.opened", "alice", report, 5);
  await logLines("share.downloaded", "bob", bobs, 4);
  // A line written under another owner never counts towards a share of alice.
  await logLines("share.downloaded", "bob", report, 2);

  const cookies = { token: await testSession(app, { userId: "alice", isAdmin: false }) };
  const reply = await app.inject({ method: "GET", url: "/shares/me", cookies });
  assert.equal(reply.statusCode, 200, reply.body);

  const shares: Array<{ id: string; downloads?: number }> = reply.json().shares;
  const downloads = Object.fromEntries(shares.map((share) => [share.id, share.downloads]));
  assert.deepEqual(downloads, { [report]: 3, [photos]: 1, [quiet]: 0 });
});

test("a cleared activity log counts no downloads", async () => {
  await prisma.activityEvent.deleteMany({});
  const cookies = { token: await testSession(app, { userId: "alice", isAdmin: false }) };
  const reply = await app.inject({ method: "GET", url: "/shares/me", cookies });
  assert.equal(reply.statusCode, 200, reply.body);
  const shares: Array<{ downloads?: number }> = reply.json().shares;
  assert.ok(shares.length > 0);
  assert.ok(shares.every((share) => share.downloads === 0));
});
