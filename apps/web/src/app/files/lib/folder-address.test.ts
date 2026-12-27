import assert from "node:assert/strict";
import { test } from "node:test";

import { filesAddress, findFolder, folderPath } from "./folder-address";

const folder = (id: string, name: string, parentId: string | null = null) => ({ id, name, parentId });
const folders = [
  folder("id-moller", "Möller"),
  folder("id-muller", "Müller"),
  folder("id-clients", "Clients"),
  folder("id-acme", "Acme & Co", "id-clients"),
  folder("id-signs", "+++"),
];

test("the address holds the folder id, so names that look alike stay apart", () => {
  assert.equal(filesAddress("", "id-muller"), "/files?folder=id-muller");
  assert.equal(findFolder("id-muller", folders)?.name, "Müller");
  assert.equal(findFolder("id-moller", folders)?.name, "Möller");
});

test("no folder in the address is the root, and other parts of the address stay", () => {
  assert.equal(filesAddress("folder=id-muller", null), "/files");
  assert.equal(filesAddress("q=a&folder=id-muller", null), "/files?q=a");
  assert.equal(filesAddress("q=a", "id-acme"), "/files?q=a&folder=id-acme");
  assert.equal(findFolder(null, folders), null);
});

test("an address with folder names from an older version still opens the folder", () => {
  assert.equal(findFolder("clients", folders)?.id, "id-clients");
  assert.equal(findFolder("clients/acme-co", folders)?.id, "id-acme");
  assert.equal(findFolder("id-signs", folders)?.id, "id-signs");
});

test("an old address finds the folder below the right one of two names that look alike", () => {
  const nested = [...folders, folder("id-deep", "Deep", "id-muller")];
  assert.equal(findFolder("mller/deep", nested)?.id, "id-deep");
});

test("a folder that is gone is not found", () => {
  assert.equal(findFolder("id-deleted", folders), null);
  assert.equal(findFolder("clients/gone", folders), null);
});

test("the path runs from the top folder to the folder itself", () => {
  assert.deepEqual(
    folderPath("id-acme", folders).map((item) => item.name),
    ["Clients", "Acme & Co"]
  );
  assert.deepEqual(folderPath(null, folders), []);
});
