import assert from "node:assert/strict";
import { test } from "node:test";
import { serializerCompiler } from "fastify-type-provider-zod";

import { UserResponseSchema } from "./dto";

const user = {
  id: "u1",
  firstName: "Ada",
  lastName: "Lovelace",
  username: "ada",
  email: "ada@example.com",
  image: null,
  isAdmin: false,
  isActive: true,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
};

const serialize = serializerCompiler({ schema: UserResponseSchema, method: "GET", url: "/test", httpStatus: "200" });

test("a storage limit from the database becomes a number", () => {
  assert.equal(UserResponseSchema.parse({ ...user, storageLimitBytes: 5_000_000n }).storageLimitBytes, 5_000_000);
  assert.equal(UserResponseSchema.parse({ ...user, storageLimitBytes: null }).storageLimitBytes, null);
});

test("a parsed user goes out through a route response schema unchanged", () => {
  const parsed = UserResponseSchema.parse({ ...user, storageLimitBytes: 5_000_000n, password: "hash" });
  const body = JSON.parse(serialize(parsed));
  assert.equal(body.storageLimitBytes, 5_000_000);
  assert.equal(body.createdAt, "2026-01-01T00:00:00.000Z");
  assert.equal("password" in body, false);
});
