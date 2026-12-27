import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
let EmailService: typeof import("../email/service").EmailService;
let originalSend: unknown;
let mailedTo: string[] = [];
let refused: string[] = [];

before(async () => {
  process.env.APP_URL = "https://files.example.test";
  ({ prisma } = await import("../../shared/prisma"));
  ({ EmailService } = await import("../email/service"));
  originalSend = EmailService.prototype.sendShareNotification;
  EmailService.prototype.sendShareNotification = async (to: string) => {
    if (refused.includes(to)) throw new Error("550 no such user");
    mailedTo = [...mailedTo, to];
  };
  app = await routeApp();
  await prisma.user.create({
    data: { id: "alice", firstName: "Alice", lastName: "T", username: "alice", email: "alice@example.test" },
  });
});

beforeEach(async () => {
  mailedTo = [];
  refused = [];
  await prisma.share.deleteMany();
  const security = await prisma.shareSecurity.create({ data: {} });
  await prisma.share.create({
    data: {
      id: "s1",
      name: "Photos",
      creatorId: "alice",
      securityId: security.id,
      recipients: { create: [{ email: "bob@example.test" }, { email: "carol@example.test" }] },
      alias: { create: { alias: "holiday" } },
    },
  });
});

after(async () => {
  EmailService.prototype.sendShareNotification = originalSend as never;
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

const asAlice = async (method: "POST" | "DELETE", url: string, payload: object) =>
  app.inject({
    method,
    url,
    cookies: { token: await testSession(app, { userId: "alice", isAdmin: false }) },
    payload,
  });

const notify = (payload: object) => asAlice("POST", "/shares/s1/notify", payload);
const stored = async () =>
  (await prisma.shareRecipient.findMany({ where: { shareId: "s1" } })).map((row) => row.email).sort();

test("only the picked address gets the mail", async () => {
  const res = await notify({ emails: ["Carol@example.test"] });
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(mailedTo, ["carol@example.test"]);
  assert.deepEqual(res.json().notifiedRecipients, ["carol@example.test"]);
  assert.deepEqual(res.json().failedRecipients, []);
});

test("without a list everybody gets the mail, as before", async () => {
  const res = await notify({});
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual([...mailedTo].sort(), ["bob@example.test", "carol@example.test"]);
});

test("an address that is not on the share is never mailed", async () => {
  const alone = await notify({ emails: ["stranger@example.test"] });
  assert.equal(alone.statusCode, 400, alone.body);
  const mixed = await notify({ emails: ["stranger@example.test", "bob@example.test"] });
  assert.equal(mixed.statusCode, 200, mixed.body);
  assert.deepEqual(mixed.json().failedRecipients, ["stranger@example.test"]);
  assert.deepEqual(mailedTo, ["bob@example.test"]);
});

test("the answer names who did not get the mail", async () => {
  refused = ["bob@example.test"];
  const res = await notify({});
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(res.json().notifiedRecipients, ["carol@example.test"]);
  assert.deepEqual(res.json().failedRecipients, ["bob@example.test"]);
});

test("when no mail went out the answer is an error", async () => {
  refused = ["bob@example.test", "carol@example.test"];
  const res = await notify({});
  assert.equal(res.statusCode, 502, res.body);
  assert.match(res.json().error, /no mail/i);
});

test("with email switched off the answer says so", async () => {
  EmailService.prototype.sendShareNotification = originalSend as never;
  try {
    const res = await notify({});
    assert.equal(res.statusCode, 400, res.body);
    assert.equal(res.json().error, "SMTP is not enabled");
  } finally {
    EmailService.prototype.sendShareNotification = async (to: string) => {
      if (refused.includes(to)) throw new Error("550 no such user");
      mailedTo = [...mailedTo, to];
    };
  }
});

test("an address is stored once, whatever its capitals", async () => {
  const res = await asAlice("POST", "/shares/s1/recipients", {
    emails: ["Bob@Example.test", "dave@example.test", "DAVE@example.test"],
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(await stored(), ["bob@example.test", "carol@example.test", "dave@example.test"]);
});

test("a recipient stored twice by an older version gets one mail and is removed in one go", async () => {
  await prisma.shareRecipient.create({ data: { shareId: "s1", email: "Bob@example.test" } });
  const res = await notify({ emails: ["bob@example.test"] });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(mailedTo.length, 1);

  const removed = await asAlice("DELETE", "/shares/s1/recipients", { emails: ["bob@example.test"] });
  assert.equal(removed.statusCode, 200, removed.body);
  assert.deepEqual(await stored(), ["carol@example.test"]);
});
