import assert from "node:assert/strict";
import { test } from "node:test";

import { sharesByItem } from "./item-shares";

test("a file in two shares lists both, a folder its own, an unshared item nothing", () => {
  const map = sharesByItem([
    { id: "s1", files: [{ id: "f1" }], folders: [{ id: "d1" }] },
    { id: "s2", files: [{ id: "f1" }, { id: "f2" }], folders: [] },
  ]);
  assert.deepEqual(
    map.get("f1")?.map((share) => share.id),
    ["s1", "s2"]
  );
  assert.deepEqual(
    map.get("d1")?.map((share) => share.id),
    ["s1"]
  );
  assert.equal(map.get("f3"), undefined);
});
