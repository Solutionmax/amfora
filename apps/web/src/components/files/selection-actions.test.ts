import assert from "node:assert/strict";
import { test } from "node:test";

import { fileSelectionActions, selectedBytes } from "./selection-actions";

const t = ((key: string) => key) as unknown as Parameters<typeof fileSelectionActions>[0];

test("only the actions with a handler show, in a fixed order", () => {
  const noop = () => {};
  assert.deepEqual(
    fileSelectionActions(t, { onDelete: noop, onShare: noop }).map((action) => action.key),
    ["share", "delete"]
  );
  assert.equal(fileSelectionActions(t, {}).length, 0);
});

test("the ticked size adds files and folder totals, and reads text numbers", () => {
  assert.equal(selectedBytes([{ size: 10 }, { size: "5" }], [{ totalSize: "100" }, { totalSize: null }]), 115);
});
