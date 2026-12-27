import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

// Whoever opens a share gets the files, never who else it was sent to.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  app = await routeApp();
  for (const id of ["maker", "other"]) {
    await prisma.user.create({
      data: { id, firstName: id, lastName: "T", username: id, email: `${id}@example.test` },
    });
  }
  const folder = await prisma.folder.create({ data: { name: "Trip", objectName: "maker/trip", userId: "maker" } });
  await prisma.share.create({
    data: {
      id: "s1",
      name: "Photos",
      notifyOnDownload: true,
      creator: { connect: { id: "maker" } },
      security: { create: {} },
      files: {
        create: { name: "a.txt", extension: "txt", size: 3n, objectName: "maker/a.txt", userId: "maker" },
      },
      folders: { connect: { id: folder.id } },
      recipients: { create: [{ email: "bob@example.test" }] },
      alias: { create: { alias: "photos" } },
    },
  });
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

const open = async (url: string, user?: string) => {
  const cookies = user ? { token: await testSession(app, { userId: user, isAdmin: false }) } : undefined;
  const res = await app.inject({ method: "GET", url, cookies });
  assert.equal(res.statusCode, 200, res.body);
  return res;
};

test("a visitor gets the files and folders, not the recipients or the accounts behind them", async () => {
  for (const [url, user] of [["/shares/s1"], ["/shares/alias/photos"], ["/shares/s1", "other"]] as const) {
    const res = await open(url, user);
    assert.doesNotMatch(res.body, /bob@example\.test|"recipients"|"creatorId"|"userId"|"notifyOnDownload"/);
    const { share } = res.json();
    assert.equal(share.name, "Photos");
    assert.equal(share.security.hasPassword, false);
    assert.deepEqual(
      share.files.map((file: { name: string; objectName: string }) => [file.name, file.objectName]),
      [["a.txt", "maker/a.txt"]]
    );
    assert.equal(share.folders[0].name, "Trip");
    assert.equal(share.alias.alias, "photos");
  }
});

test("the maker still gets everything by id, which is what the share screens and API keys read", async () => {
  const { share } = (await open("/shares/s1", "maker")).json();
  assert.equal(share.creatorId, "maker");
  assert.equal(share.notifyOnDownload, true);
  assert.deepEqual(
    share.recipients.map((recipient: { email: string }) => recipient.email),
    ["bob@example.test"]
  );
  assert.equal(share.files[0].userId, "maker");
  assert.equal(share.folders[0].userId, "maker");
});

test("opening a share is still written down for its maker", async () => {
  assert.ok(await prisma.activityEvent.findFirst({ where: { action: "share.opened", ownerId: "maker" } }));
});

test("a link preview shows nothing but the name of a share or receive link with a password", async () => {
  const locked = "not-a-real-hash";
  await prisma.share.update({ where: { id: "s1" }, data: { description: "For the family" } });
  const preview = async (url: string) => (await open(url)).json();
  const before = await preview("/shares/alias/photos/metadata");
  assert.deepEqual([before.description, before.totalFiles, before.totalFolders], ["For the family", 1, 1]);

  await prisma.share.update({ where: { id: "s1" }, data: { security: { update: { password: locked } } } });
  assert.deepEqual(await preview("/shares/alias/photos/metadata"), {
    name: "Photos",
    description: null,
    totalFiles: 0,
    totalFolders: 0,
    hasPassword: true,
    isExpired: false,
    isMaxViewsReached: false,
    groupOnly: false,
  });

  await prisma.reverseShare.create({
    data: {
      name: "Inbox",
      description: "Send the contract here",
      maxFiles: 3,
      password: locked,
      creatorId: "maker",
      alias: { create: { alias: "inbox" } },
    },
  });
  assert.deepEqual(await preview("/reverse-shares/alias/inbox/metadata"), {
    name: "Inbox",
    description: null,
    totalFiles: 0,
    hasPassword: true,
    isExpired: false,
    isInactive: false,
    maxFiles: null,
  });
});
