import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

// A storage limit per group, one group's own page, and the usage figures behind both.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
let limits: typeof import("../storage/limit");
let accounting: typeof import("../storage/accounting");

const MB = 1024 * 1024;
let designId = "";
let clientsId = "";

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  limits = await import("../storage/limit");
  accounting = await import("../storage/accounting");
  app = await routeApp();

  for (const id of ["boss", "emma", "sofia", "james", "solo"]) {
    await prisma.user.create({
      data: { id, firstName: id, lastName: "Test", username: id, email: `${id}@example.test`, isAdmin: id === "boss" },
    });
  }
  await prisma.appConfig.update({ where: { key: "maxTotalStoragePerUser" }, data: { value: String(50 * MB) } });
  designId = (
    await prisma.group.create({
      data: {
        name: "Design team",
        description: "Brand work",
        members: { create: [{ userId: "emma" }, { userId: "sofia" }] },
      },
    })
  ).id;
  clientsId = (
    await prisma.group.create({
      data: { name: "Clients", members: { create: [{ userId: "james" }, { userId: "emma" }] } },
    })
  ).id;

  await prisma.file.create({
    data: { name: "a", extension: "bin", size: BigInt(4 * MB), objectName: "emma/a", userId: "emma" },
  });
  await prisma.file.create({
    data: { name: "b", extension: "bin", size: BigInt(6 * MB), objectName: "sofia/b", userId: "sofia" },
  });
  const link = await prisma.reverseShare.create({ data: { name: "Inbox", creatorId: "sofia" } });
  await prisma.reverseShareFile.create({
    data: { name: "c", extension: "bin", size: BigInt(MB), objectName: "sofia/c", reverseShareId: link.id },
  });
  await prisma.uploadReservation.create({
    data: { objectName: "james/r", ownerId: "james", size: BigInt(2 * MB), expiresAt: new Date(Date.now() + 60_000) },
  });
  // A legacy grant without a reservation counts for the maker of the receive link.
  const jamesLink = await prisma.reverseShare.create({ data: { name: "Drop", creatorId: "james" } });
  await prisma.reverseUpload.create({
    data: {
      objectName: "james/legacy",
      filename: "legacy",
      size: BigInt(MB),
      reverseShareId: jamesLink.id,
      expiresAt: new Date(Date.now() + 60_000),
    },
  });
  for (const [index, name] of ["Brand guidelines 2027", "Spring catalogue"].entries()) {
    await prisma.share.create({
      data: {
        name,
        creator: { connect: { id: index ? "sofia" : "emma" } },
        group: { connect: { id: designId } },
        security: { create: {} },
        createdAt: new Date(Date.UTC(2026, 11, index + 1)),
      },
    });
  }
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

const as = async (userId: string) => ({ token: await testSession(app, { userId, isAdmin: userId === "boss" }) });
const call = async (method: "GET" | "PATCH", url: string, userId?: string, payload?: object) =>
  app.inject({ method, url, cookies: userId ? await as(userId) : undefined, payload });
const setGroupLimit = (id: string, bytes: number | null) =>
  prisma.group.update({ where: { id }, data: { storageLimitBytes: bytes === null ? null : BigInt(bytes) } });
const setOwnLimit = (id: string, bytes: number | null) =>
  prisma.user.update({ where: { id }, data: { storageLimitBytes: bytes === null ? null : BigInt(bytes) } });

test("usageByOwner adds up what ownerUsage counts, for every owner at once", async () => {
  const all = await accounting.usageByOwner();
  for (const id of ["emma", "sofia", "james", "solo"]) {
    assert.equal(all.get(id) ?? 0n, await accounting.ownerUsage(id), id);
  }
  assert.equal(all.get("james"), BigInt(3 * MB));
});

test("the limit is the own one, else the highest of the groups, else the default", async () => {
  assert.deepEqual(
    { ...(await limits.resolveStorageLimit("emma")) },
    { bytes: BigInt(50 * MB), source: "default", ownBytes: null, groupBytes: null, defaultBytes: BigInt(50 * MB) }
  );

  await setGroupLimit(designId, 10 * MB);
  await setGroupLimit(clientsId, 20 * MB);
  assert.equal(await limits.storageLimitOf("emma"), BigInt(20 * MB), "the highest group wins");
  assert.equal(await limits.storageLimitOf("sofia"), BigInt(10 * MB), "a lower group limit applies too");
  assert.equal((await limits.resolveStorageLimit("sofia")).source, "group");
  assert.equal(await limits.storageLimitOf("solo"), BigInt(50 * MB));

  await setOwnLimit("emma", 5 * MB);
  assert.equal(await limits.storageLimitOf("emma"), BigInt(5 * MB), "an own limit always wins");
  assert.equal((await limits.resolveStorageLimit("emma")).source, "own");

  await setOwnLimit("emma", null);
  await setGroupLimit(designId, null);
  await setGroupLimit(clientsId, null);
});

test("an upload is held to the group limit", async () => {
  await setGroupLimit(designId, 7 * MB);
  try {
    const tryUpload = (size: number) =>
      prisma.$transaction((tx) => accounting.checkOwnerQuota(tx, "sofia", BigInt(size)));
    await assert.rejects(tryUpload(MB), /quota/, "sofia keeps 7 MB already");
    await setGroupLimit(designId, 8 * MB);
    await tryUpload(MB);
  } finally {
    await setGroupLimit(designId, null);
  }
});

test("an administrator sets and clears the limit of a group", async () => {
  const set = await call("PATCH", `/groups/${designId}`, "boss", { storageLimitBytes: 100 * MB });
  assert.equal(set.statusCode, 200, set.body);
  assert.equal(set.json().group.storageLimitBytes, 100 * MB);

  const list = await call("GET", "/groups", "boss");
  const listed = list.json().groups.find((group: any) => group.id === designId);
  assert.equal(listed.storageLimitBytes, 100 * MB);

  const cleared = await call("PATCH", `/groups/${designId}`, "boss", { storageLimitBytes: null });
  assert.equal(cleared.json().group.storageLimitBytes, null);
});

test("a limit that is not a positive whole number is refused", async () => {
  for (const storageLimitBytes of [-1, 0, 1.5, "10"]) {
    const res = await call("PATCH", `/groups/${designId}`, "boss", { storageLimitBytes });
    assert.equal(res.statusCode, 400, `${storageLimitBytes} answered ${res.statusCode}`);
  }
});

test("members cannot change the limit of a group", async () => {
  const res = await call("PATCH", `/groups/${designId}`, "emma", { storageLimitBytes: 100 * MB });
  assert.equal(res.statusCode, 403);
});

test("a group's page has its members' storage, the total and the shares made for it", async () => {
  const res = await call("GET", `/groups/${designId}`, "boss");
  assert.equal(res.statusCode, 200, res.body);
  const { group } = res.json();
  assert.equal(group.name, "Design team");
  assert.equal(group.shareCount, 2);
  assert.deepEqual(
    group.members.map((m: any) => [m.id, m.storageUsedBytes]),
    [
      ["emma", 4 * MB],
      ["sofia", 7 * MB],
    ]
  );
  assert.equal(group.storedBytes, 11 * MB);
  assert.deepEqual(
    group.shares.map((s: any) => [s.name, s.creator.firstName]),
    [
      ["Spring catalogue", "sofia"],
      ["Brand guidelines 2027", "emma"],
    ]
  );
});

test("a group's page is for administrators, and 404 for a group that is not there", async () => {
  assert.equal((await call("GET", `/groups/${designId}`, "emma")).statusCode, 403);
  assert.equal((await call("GET", `/groups/${designId}`)).statusCode, 401);
  assert.equal((await call("GET", "/groups/nothing-here", "boss")).statusCode, 404);
  assert.equal((await call("GET", "/groups/pickable", "emma")).statusCode, 200, "pickable is still its own route");
});
