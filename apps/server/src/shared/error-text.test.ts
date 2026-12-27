import assert from "node:assert/strict";
import { after, test } from "node:test";

import { useTestDatabase } from "../../test-support/test-db";
import { errorText } from "./error-text";

const database = useTestDatabase();
after(() => database.cleanup());

const messageOf = async (act: () => Promise<unknown>) => {
  try {
    await act();
  } catch (error) {
    return errorText(error);
  }
  throw new Error("expected a failure");
};

test("what the database says stays in the log, a sentence of our own goes through", async (t) => {
  const { prisma } = await import("./prisma");
  const log = t.mock.method(console, "error", () => undefined);
  const user = { firstName: "A", lastName: "B", username: "a", email: "a@example.test" };
  await prisma.user.create({ data: user });

  assert.equal(await messageOf(() => prisma.user.create({ data: user })), "That already exists.");
  assert.equal(await messageOf(() => prisma.user.delete({ where: { id: "none" } })), "Not found.");
  const mangled = await messageOf(() => prisma.user.create({ data: { nope: 1 } as never }));
  assert.equal(mangled, "Something went wrong. Please try again.");
  assert.equal(log.mock.callCount(), 3);

  assert.equal(errorText(new Error("User not found")), "User not found");
  assert.equal(errorText("text"), "Something went wrong. Please try again.");
  await prisma.$disconnect();
});
