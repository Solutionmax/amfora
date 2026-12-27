import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { createAccount } from "../../../test-support/accounts";
import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";

const database = useTestDatabase();
let prisma: typeof import("../../shared/prisma").prisma;
let app: FastifyInstance;

const asBoss = async () => ({ cookies: { token: await testSession(app, { userId: "boss", isAdmin: true }) } });
/** Every way to take an administrator away, as the administrator "boss". */
const ways: Record<string, (id: string) => Promise<{ statusCode: number; body: string }>> = {
  deactivate: async (id) => app.inject({ method: "PATCH", url: `/users/${id}/deactivate`, ...(await asBoss()) }),
  delete: async (id) => app.inject({ method: "DELETE", url: `/users/${id}`, ...(await asBoss()) }),
  "take the role away from": async (id) =>
    app.inject({ method: "PUT", url: "/users", ...(await asBoss()), payload: { id, isAdmin: false } }),
};

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  app = await routeApp();
});

beforeEach(async () => {
  await prisma.user.deleteMany({});
  await createAccount("boss", { isAdmin: true });
  await createAccount("member");
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

for (const [name, act] of Object.entries(ways)) {
  test(`${name} the last active administrator: refused, and nothing changed`, async () => {
    await createAccount("retired", { isAdmin: true, isActive: false });
    const answer = await act("boss");
    assert.equal(answer.statusCode, 400, answer.body);
    assert.match(JSON.parse(answer.body).error, /last active administrator/);
    const boss = await prisma.user.findUniqueOrThrow({ where: { id: "boss" } });
    assert.deepEqual([boss.isAdmin, boss.isActive, boss.sessionVersion], [true, true, 0]);
  });

  test(`${name} an administrator while another one is active: works`, async () => {
    await createAccount("second", { isAdmin: true });
    const answer = await act("second");
    assert.equal(answer.statusCode, 200, answer.body);
  });

  test(`${name} a member: works as before`, async () => {
    const answer = await act("member");
    assert.equal(answer.statusCode, 200, answer.body);
  });
}
