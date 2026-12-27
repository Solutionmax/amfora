import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import multipart from "@fastify/multipart";
import type { FastifyInstance } from "fastify";

import { testSession } from "../test-support/session";
import { useTestDatabase } from "../test-support/test-db";

delete process.env.API_BODY_LIMIT_MB;
const database = useTestDatabase();
const MB = 1024 * 1024;
let app: FastifyInstance;
let admin: string;

before(async () => {
  const { prisma } = await import("./shared/prisma");
  const { buildApp } = await import("./app");
  app = (await buildApp()) as unknown as FastifyInstance;
  await app.register(multipart, { limits: { fileSize: 32 * MB, files: 1 } });
  const { registerRoutes } = await import("./routes");
  registerRoutes(app as never);
  await app.ready();
  const { id } = await prisma.user.create({
    data: { firstName: "A", lastName: "B", username: "admin", email: "admin@example.test", isAdmin: true },
  });
  admin = await testSession(app, { userId: id, isAdmin: true });
});
after(async () => {
  await app?.close();
  database.cleanup();
});

const post = (url: string, bytes: number) =>
  app.inject({
    method: "POST",
    url,
    headers: { "content-type": "application/json" },
    payload: JSON.stringify({ emailOrUsername: "a".repeat(bytes), password: "wrong-password" }),
  });

test("a visitor cannot make the server read and parse a body of many megabytes", async () => {
  assert.equal((await post("/auth/login", 3 * MB)).statusCode, 413);
  assert.notEqual((await post("/auth/login", 1000)).statusCode, 413);
});

test("finishing the largest possible upload, 10,000 parts, fits", async () => {
  const parts = Array.from({ length: 10_000 }, (_, i) => ({ PartNumber: i + 1, ETag: `"${"a".repeat(64)}"` }));
  const answer = await app.inject({
    method: "POST",
    url: "/files/multipart/complete",
    cookies: { token: admin },
    payload: { uploadId: "u", objectName: "o", parts },
  });
  assert.notEqual(answer.statusCode, 413);
});

test("a logo keeps its own, larger limit", async () => {
  const send = (bytes: number) => {
    const head =
      '--x\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n';
    return app.inject({
      method: "POST",
      url: "/app/logo",
      cookies: { token: admin },
      headers: { "content-type": "multipart/form-data; boundary=x" },
      payload: Buffer.concat([Buffer.from(head), Buffer.alloc(bytes), Buffer.from("\r\n--x--\r\n")]),
    });
  };
  const fits = await send(4 * MB);
  assert.equal(fits.statusCode, 400, fits.body);
  assert.match(fits.body, /unsupported image/i); // it was read whole and only refused because it is no picture
  assert.match((await send(6 * MB)).body, /Maximum size is 5MB/);
});
