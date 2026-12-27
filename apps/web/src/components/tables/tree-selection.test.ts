import assert from "node:assert/strict";
import { test } from "node:test";

import { partlySelected, toggleItem, withContents } from "./tree-selection";

const items = [
  { id: "clients", parentId: null },
  { id: "acme", parentId: "clients" },
  { id: "acme.txt", parentId: "acme" },
  { id: "offer.txt", parentId: "clients" },
  { id: "salary.txt", parentId: "clients" },
  { id: "loose.txt", parentId: null },
];
const sorted = (ids: Iterable<string>) => [...ids].sort();

test("ticking one file in a folder picks that file only, never the folder around it", () => {
  assert.deepEqual(toggleItem(items, [], "offer.txt"), ["offer.txt"]);
  assert.deepEqual(toggleItem(items, [], "acme.txt"), ["acme.txt"]);
});

test("ticking a folder picks it with everything in it", () => {
  assert.deepEqual(sorted(toggleItem(items, [], "clients")), [
    "acme",
    "acme.txt",
    "clients",
    "offer.txt",
    "salary.txt",
  ]);
});

test("unticking a file in a ticked folder takes the folder out and keeps the rest", () => {
  const all = toggleItem(items, [], "clients");
  assert.deepEqual(sorted(toggleItem(items, all, "salary.txt")), ["acme", "acme.txt", "offer.txt"]);
  assert.deepEqual(sorted(toggleItem(items, all, "acme.txt")), ["offer.txt", "salary.txt"]);
});

test("a share that names only the folder shows its contents as picked, and one of them can be left out", () => {
  assert.deepEqual(sorted(withContents(items, ["clients"])), [
    "acme",
    "acme.txt",
    "clients",
    "offer.txt",
    "salary.txt",
  ]);
  assert.deepEqual(sorted(toggleItem(items, ["clients"], "salary.txt")), ["acme", "acme.txt", "offer.txt"]);
});

test("unticking a folder takes out everything in it", () => {
  assert.deepEqual(toggleItem(items, ["clients", "acme", "offer.txt", "loose.txt"], "clients"), ["loose.txt"]);
});

test("a folder counts as partly picked while only something in it is picked", () => {
  assert.deepEqual(sorted(partlySelected(items, new Set(["acme.txt"]))), ["acme", "clients"]);
  assert.deepEqual(sorted(partlySelected(items, new Set(["acme", "acme.txt"]))), ["clients"]);
  assert.deepEqual(sorted(partlySelected(items, new Set(["loose.txt"]))), []);
});
