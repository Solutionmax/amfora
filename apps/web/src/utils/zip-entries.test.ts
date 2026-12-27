import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";

import { buildZip } from "./zip-download";
import { downloadItemsOf, folderEntries, leaveOut, pickedEntries, zipEntryNames } from "./zip-entries";

test("two files with one name both get into the zip", () => {
  assert.deepEqual(zipEntryNames(["a.txt", "a.txt", "A.TXT", "a (1).txt", "map/a.txt"]), [
    "a.txt",
    "a (1).txt",
    "A (2).TXT",
    "a (1) (1).txt",
    "map/a.txt",
  ]);
  assert.deepEqual(zipEntryNames(["README", "README", ".env", ".env"]), ["README", "README (1)", ".env", ".env (1)"]);
});

test("a file never takes the place of a folder", () => {
  assert.deepEqual(zipEntryNames(["photos", "photos/a.jpg"]), ["photos (1)", "photos/a.jpg"]);
});

test("a name cannot lead out of the folder the zip is unpacked in", () => {
  assert.deepEqual(zipEntryNames(["../../etc/x", "/abs", "a\\..\\b.txt", "a\nb.txt"]), [
    "_/_/etc/x",
    "_/abs",
    "a/_/b.txt",
    "ab.txt",
  ]);
  assert.deepEqual(zipEntryNames(["..", " ", "."]), ["_", "_ (1)", "_ (2)"]);
  assert.deepEqual(zipEntryNames(["Résumé été.pdf", "日本語/…/v1.2.txt"]), ["Résumé été.pdf", "日本語/…/v1.2.txt"]);
});

test("the contents of a folder keep their paths, and an empty folder is kept", () => {
  const folders = [
    { id: "sub", name: "Sub", parentId: "top" },
    { id: "empty", name: "Empty", parentId: "sub" },
    { id: "other", name: "Other", parentId: null },
  ];
  const files = [
    { name: "a", folderId: "top" },
    { name: "b", folderId: "sub" },
    { name: "c", folderId: "other" },
  ];
  assert.deepEqual(folderEntries(files, folders, "top", "Top"), [
    { file: files[0], path: "Top" },
    { file: files[1], path: "Top/Sub" },
    { file: null, path: "Top/Sub/Empty" },
  ]);
  assert.deepEqual(folderEntries([], [], "top"), [], "nothing to download is nothing");
  assert.deepEqual(folderEntries([], [], "top", "Top"), [{ file: null, path: "Top" }]);
});

test("the zip holds every file and the empty folder", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => new Response(`bytes of ${url}`));
  const zip = await buildZip([
    { url: "one", name: "a.txt" },
    { url: "two", name: "a.txt" },
    { url: null, name: "Top/Empty" },
  ]);
  const read = await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" }));
  assert.equal(await read.file("a.txt")?.async("string"), "bytes of one");
  assert.equal(await read.file("a (1).txt")?.async("string"), "bytes of two");
  assert.equal(read.files["Top/Empty/"]?.dir, true);
});

test("everything of a share is in its zip once, also what comes out of a folder that is not shared", async () => {
  // Shared: the folder Map with Sub in it, the folder Loose out of an unshared one, and two files.
  const folders = [
    { id: "map", name: "Map", parentId: null },
    { id: "sub", name: "Sub", parentId: "map" },
    { id: "loose", name: "Loose", parentId: "private" },
  ];
  const files = [
    { name: "top.txt", folderId: null },
    { name: "from private.txt", folderId: "private" },
    { name: "in map.txt", folderId: "map" },
    { name: "in sub.txt", folderId: "sub" },
  ];
  const entries = pickedEntries({ files, folders }, files, folders);
  const items = await downloadItemsOf(entries, async (file) => `to ${file.name}`);
  assert.deepEqual(items, [
    { url: "to top.txt", name: "top.txt" },
    { url: "to from private.txt", name: "from private.txt" },
    { url: "to in map.txt", name: "Map/in map.txt" },
    { url: "to in sub.txt", name: "Map/Sub/in sub.txt" },
    { url: null, name: "Loose" },
  ]);
});

test("files that cannot be downloaded are left out and counted", () => {
  const files = [
    { id: "good", folderId: "a", isBlocked: false },
    { id: "bad", folderId: "b", isBlocked: true },
  ];
  const folders = [
    { id: "a", name: "A", parentId: null },
    { id: "b", name: "B", parentId: "a" },
  ];
  const { entries, leftOut } = leaveOut(folderEntries(files, folders, "a"), (file) => file.isBlocked);

  assert.deepEqual(
    entries.map(({ file }) => file?.id),
    ["good"]
  );
  assert.equal(leftOut, 1);
});
