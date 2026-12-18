import assert from "node:assert/strict";
import { test } from "node:test";

import { CreateShareSchema, UpdateShareItemsSchema, UpdateShareRecipientsSchema, UpdateShareSchema } from "./dto";

// Lists a client sends have a generous ceiling, so one request cannot carry an unbounded array.
const ids = (count: number) => Array.from({ length: count }, (_, i) => `id${i}`);
const emails = (count: number) => Array.from({ length: count }, (_, i) => `person${i}@example.com`);

test("a share takes up to 1000 files and 1000 folders, not more", () => {
  assert.equal(CreateShareSchema.safeParse({ files: ids(1000), folders: ids(1000) }).success, true);
  assert.equal(CreateShareSchema.safeParse({ files: ids(1001) }).success, false);
  assert.equal(CreateShareSchema.safeParse({ folders: ids(1001) }).success, false);
  assert.equal(UpdateShareItemsSchema.safeParse({ files: ids(1000) }).success, true);
  assert.equal(UpdateShareItemsSchema.safeParse({ files: ids(1001) }).success, false);
  assert.equal(UpdateShareItemsSchema.safeParse({ folders: ids(1001) }).success, false);
});

test("a share takes up to 100 recipients, not more", () => {
  assert.equal(CreateShareSchema.safeParse({ files: ids(1), recipients: emails(100) }).success, true);
  assert.equal(CreateShareSchema.safeParse({ files: ids(1), recipients: emails(101) }).success, false);
  assert.equal(UpdateShareSchema.safeParse({ id: "s1", recipients: emails(101) }).success, false);
  assert.equal(UpdateShareRecipientsSchema.safeParse({ emails: emails(100) }).success, true);
  assert.equal(UpdateShareRecipientsSchema.safeParse({ emails: emails(101) }).success, false);
});

test("a share without files or folders keeps its own message", () => {
  const result = CreateShareSchema.safeParse({ name: "empty" });
  assert.equal(result.success, false);
  assert.equal(result.error?.issues[0]?.message, "At least one file or folder must be selected to create a share");
});
