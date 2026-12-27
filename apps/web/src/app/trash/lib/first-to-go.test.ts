import assert from "node:assert/strict";
import { test } from "node:test";

import { firstToGo } from "./first-to-go";

test("of items with as many days left, the one deleted first goes first", () => {
  const items = ["2026-12-24T16:00:00.000Z", "2026-12-24T09:00:00.000Z", "2026-12-24T12:00:00.000Z"];
  assert.equal(firstToGo(items.map((deletedAt) => ({ deletedAt })))?.deletedAt, items[1]);
  assert.equal(firstToGo([]), null);
});
