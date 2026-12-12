import assert from "node:assert/strict";
import { test } from "node:test";

import { shownFolderOf } from "./share-browse";

test("a file shows in its folder only when that folder is part of the share", () => {
  const shared = new Set(["photos"]);
  assert.equal(shownFolderOf("photos", shared), "photos");
  assert.equal(shownFolderOf("contracts", shared), null); // shared on its own from an unshared folder
  assert.equal(shownFolderOf(null, shared), null);
  assert.equal(shownFolderOf(undefined, new Set()), null);
});
