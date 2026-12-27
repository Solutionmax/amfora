import assert from "node:assert/strict";
import { test } from "node:test";

import {
  changedFields,
  filesInFolder,
  filterShares,
  folderWithContents,
  formFromShare,
  matchesFilter,
  openFirst,
  parseViewLimit,
  pickedAmong,
  selectionState,
  shareEnd,
  shareUrl,
  toggleAll,
  toLocalInputValue,
  topLevelItems,
} from "./share-list";

const future = new Date(Date.now() + 86_400_000).toISOString();
const past = new Date(Date.now() - 86_400_000).toISOString();

const shares = [
  { id: "a", name: "Offer for Hoasted", expiration: null },
  { id: "b", name: "Launch video", expiration: future },
  { id: "c", name: "Brand photos", expiration: past },
];

test("active holds shares that never expire or are not expired yet", () => {
  assert.equal(matchesFilter(shares[0], "active"), true);
  assert.equal(matchesFilter(shares[1], "active"), true);
  assert.equal(matchesFilter(shares[2], "active"), false);
});

test("expired holds only shares whose end date has passed", () => {
  assert.deepEqual(
    filterShares(shares, "expired", "").map((s) => s.id),
    ["c"]
  );
});

test("search matches the name case-insensitively and combines with the filter", () => {
  assert.deepEqual(
    filterShares(shares, "all", "  LAUNCH ").map((s) => s.id),
    ["b"]
  );
  assert.deepEqual(filterShares(shares, "expired", "launch"), []);
  assert.equal(filterShares([{ id: "x", name: null, expiration: null }], "all", "a").length, 0);
});

test("share url uses the /s/ route with the alias", () => {
  assert.equal(shareUrl("https://share.example", "offerte-demo"), "https://share.example/s/offerte-demo");
});

const tree = {
  folders: [
    { id: "f1", parentId: null },
    { id: "f2", parentId: "f1" },
    { id: "f3", parentId: "f2" },
    { id: "other", parentId: "not-shared" },
  ],
  files: [
    { id: "loose", folderId: null },
    { id: "in-f1", folderId: "f1" },
    { id: "in-f3", folderId: "f3" },
    { id: "in-unshared", folderId: "elsewhere" },
  ],
};

test("top level shows root folders and files outside shared folders", () => {
  const { folders, files } = topLevelItems(tree);
  assert.deepEqual(
    folders.map((f) => f.id),
    ["f1", "other"]
  );
  assert.deepEqual(
    files.map((f) => f.id),
    ["loose", "in-unshared"]
  );
});

test("a folder is removed together with everything shared below it", () => {
  const { folders, files } = folderWithContents(tree, "f1");
  assert.deepEqual(folders.sort(), ["f1", "f2", "f3"]);
  assert.deepEqual(files.sort(), ["in-f1", "in-f3"]);
  assert.equal(filesInFolder(tree, "f2"), 1);
});

test("datetime-local value is in local time without seconds", () => {
  assert.equal(toLocalInputValue(new Date(2026, 9, 5, 7, 3, 59)), "2026-10-05T07:03");
});

test("view limit accepts empty or a whole number of 1 or more", () => {
  assert.deepEqual(parseViewLimit(""), { ok: true, value: null });
  assert.deepEqual(parseViewLimit(" 10 "), { ok: true, value: 10 });
  assert.deepEqual(parseViewLimit("0"), { ok: false });
  assert.deepEqual(parseViewLimit("2.5"), { ok: false });
  assert.deepEqual(parseViewLimit("-3"), { ok: false });
});

test("the box above the list says whether none, some or all listed shares are picked", () => {
  assert.equal(selectionState(["a", "b"], new Set()), "none");
  assert.equal(selectionState(["a", "b"], new Set(["a"])), "some");
  assert.equal(selectionState(["a", "b"], new Set(["a", "b"])), "all");
  assert.equal(selectionState([], new Set()), "none", "an empty list is never all picked");
});

test("select all picks what is listed and keeps shares picked under another filter", () => {
  assert.deepEqual([...toggleAll(["a", "b"], new Set())].sort(), ["a", "b"]);
  assert.deepEqual([...toggleAll(["a", "b"], new Set(["z"]))].sort(), ["a", "b", "z"]);
});

test("select all on a fully picked list clears the selection", () => {
  assert.equal(toggleAll(["a", "b"], new Set(["a", "b"])).size, 0);
  assert.equal(toggleAll(["a", "b"], new Set(["a", "b", "z"])).size, 0);
});

test("with nothing listed, select all clears what was picked under another filter", () => {
  assert.equal(toggleAll([], new Set(["z"])).size, 0);
});

test("the selection bar acts only on picked shares that are listed now", () => {
  const listed = [{ id: "a" }, { id: "b" }];
  assert.deepEqual(pickedAmong(listed, new Set(["a", "z"])), [{ id: "a" }], "z is hidden by the filter or search");
  assert.deepEqual(pickedAmong(listed, new Set(["z"])), []);
  assert.deepEqual(pickedAmong([], new Set(["a"])), []);
});

test("the end of a share reads as none, ended, today, tomorrow or a date", () => {
  const now = new Date(2026, 11, 11, 15, 0);
  assert.equal(shareEnd({ expiration: null }, now), "none");
  assert.equal(shareEnd({ expiration: new Date(2026, 11, 11, 14, 0).toISOString() }, now), "ended");
  assert.equal(shareEnd({ expiration: new Date(2026, 11, 11, 23, 0).toISOString() }, now), "today");
  assert.equal(shareEnd({ expiration: new Date(2026, 11, 12, 9, 0).toISOString() }, now), "tomorrow");
  assert.equal(shareEnd({ expiration: new Date(2026, 11, 18, 9, 0).toISOString() }, now), "date");
});

test("ended shares go to the bottom and keep their order", () => {
  const now = new Date(2026, 11, 11);
  const list = [
    { id: "a", expiration: new Date(2026, 11, 1).toISOString() },
    { id: "b", expiration: null },
    { id: "c", expiration: new Date(2026, 11, 5).toISOString() },
    { id: "d", expiration: new Date(2026, 11, 20).toISOString() },
  ];
  assert.deepEqual(
    openFirst(list, now).map((share) => share.id),
    ["b", "d", "a", "c"]
  );
});

test("the form sends only what changed, clears an end date with null, and refuses a bad view limit", () => {
  const before = formFromShare({
    name: "Q4",
    description: "",
    expiration: null,
    security: { maxViews: 50 },
    group: { id: "g1" },
  });
  assert.deepEqual(changedFields(before, { ...before }), { ok: true, changes: {} });
  assert.deepEqual(changedFields(before, { ...before, name: " Q4 board ", maxViews: "", groupId: null }), {
    ok: true,
    changes: { name: "Q4 board", maxViews: null, groupId: null },
  });
  const dated = { ...before, expiresAt: "2026-12-18T12:00" };
  const result = changedFields(dated, { ...dated, expiresAt: "" });
  assert.deepEqual(result, { ok: true, changes: { expiration: null } });
  assert.deepEqual(changedFields(before, { ...before, maxViews: "0" }), { ok: false });
});

test("a share whose views are all taken is ended, whatever its end date says", () => {
  const now = new Date();
  const later = new Date(now.getTime() + 86_400_000).toISOString();
  const share = (views: number, maxViews: number | null, expiration: string | null = later) => ({
    id: `${views} of ${maxViews}`,
    name: "S",
    expiration,
    views,
    security: { maxViews },
  });
  const full = share(2, 2);
  assert.equal(matchesFilter(full, "expired"), true);
  assert.equal(matchesFilter(full, "active"), false);
  assert.equal(shareEnd(full, now), "usedUp");
  assert.equal(shareEnd(share(2, 2, null), now), "usedUp");
  assert.equal(shareEnd(share(1, 2), now), "tomorrow");
  assert.equal(shareEnd(share(9, null, null), now), "none");
  assert.deepEqual(
    openFirst([full, share(1, 2)], now).map((s) => s.id),
    ["1 of 2", "2 of 2"]
  );
});
