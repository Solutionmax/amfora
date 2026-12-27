import assert from "node:assert/strict";
import { createServer, type Server } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { createAccount } from "../../../test-support/accounts";
import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

const database = useTestDatabase();
let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;
let server: Server;
let port = "";
let lines: string[] = [];

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  app = await routeApp();
  // A mail server that takes everything, except what comes from refused@.
  server = createServer((socket) => {
    let data = false;
    let rest = "";
    socket.write("220 test\r\n");
    socket.on("error", () => undefined);
    socket.on("data", (chunk) => {
      const parts = (rest + chunk.toString()).split("\r\n");
      rest = parts.pop() ?? "";
      for (const line of parts) {
        lines.push(line);
        if (data) {
          if (line !== ".") continue;
          data = false;
          socket.write("250 ok\r\n");
        } else if (line === "DATA") {
          data = true;
          socket.write("354 go\r\n");
        } else if (line === "QUIT") socket.end("221 bye\r\n");
        else socket.write(line.includes("refused@") ? "550 sender not allowed\r\n" : "250 ok\r\n");
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = String((server.address() as { port: number }).port);
  await createAccount("boss", { isAdmin: true });
  await createAccount("anna");
});

beforeEach(() => {
  lines = [];
});

after(async () => {
  await app?.close();
  server?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

const settings = (extra: Record<string, string> = {}) => ({
  smtpEnabled: "true",
  smtpHost: "127.0.0.1",
  smtpPort: port,
  smtpUser: "",
  smtpPass: "",
  smtpSecure: "none",
  smtpNoAuth: "true",
  smtpFromName: "Files",
  smtpFromEmail: "files@example.test",
  ...extra,
});
const send = async (payload?: object, userId = "boss") =>
  app.inject({
    method: "POST",
    url: "/app/test-smtp",
    cookies: { token: await testSession(app, { userId, isAdmin: userId === "boss" }) },
    payload,
  });

test("the test really sends a mail to the administrator, from the sender that is typed", async () => {
  const answer = await send({ smtpConfig: settings() });
  assert.equal(answer.statusCode, 200, answer.body);
  assert.equal(answer.json().to, "boss@example.test");
  assert.ok(lines.some((line) => line.startsWith("RCPT TO:<boss@example.test>")));
  assert.ok(lines.some((line) => line.startsWith("MAIL FROM:<files@example.test>")));
  assert.ok(lines.includes("Subject: Test email"));
});

test("a sender that the mail server refuses is told, instead of a success", async () => {
  const answer = await send({ smtpConfig: settings({ smtpFromEmail: "refused@example.test" }) });
  assert.equal(answer.statusCode, 400);
  assert.match(answer.json().error, /sender not allowed/);
});

test("without values the saved ones count, and a member can not send one", async () => {
  for (const [key, value] of Object.entries(settings({ smtpFromEmail: "saved@example.test" }))) {
    await prisma.appConfig.upsert({
      where: { key },
      update: { value },
      create: { key, value, type: "string", group: "email" },
    });
  }
  assert.equal((await send()).statusCode, 200);
  assert.equal((await send({})).statusCode, 200);
  const { smtpFromName: _name, smtpFromEmail: _email, ...older } = settings();
  assert.equal((await send({ smtpConfig: older })).statusCode, 200);
  assert.equal(lines.filter((line) => line.startsWith("MAIL FROM:<saved@example.test>")).length, 3);
  assert.equal((await send({}, "anna")).statusCode, 403);
});

test("switched off means no mail", async () => {
  const answer = await send({ smtpConfig: settings({ smtpEnabled: "false" }) });
  assert.equal(answer.statusCode, 400);
  assert.deepEqual(lines, []);
});
