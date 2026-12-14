import assert from "node:assert/strict";
import test from "node:test";

import { lifeFraction } from "./life";
import { baseName, MAX_SHEETS, sheetKind, tableFor } from "./sheet-kind";

test("lifeFraction runs from 1 to 0 and never leaves that range", () => {
  const from = new Date("2026-12-11T00:00:00Z");
  const until = new Date("2026-12-18T00:00:00Z");
  assert.equal(lifeFraction(from, until, from), 1);
  assert.equal(lifeFraction(from, until, new Date("2026-12-14T12:00:00Z")), 0.5);
  assert.equal(lifeFraction(from, until, new Date("2027-01-01T00:00:00Z")), 0);
  assert.equal(lifeFraction(from, until, new Date("2026-01-01T00:00:00Z")), 1);
  assert.equal(lifeFraction(from, null), 1);
  assert.equal(lifeFraction("nonsense", until), 0);
});

test("sheetKind reads the extension, whatever its case", () => {
  assert.equal(sheetKind("Q4 report.PDF"), "doc");
  assert.equal(sheetKind("Budget 2027.xlsx"), "grid");
  assert.equal(sheetKind("Board.pptx"), "slide");
  assert.equal(sheetKind("Revenue.png"), "photo");
  assert.equal(sheetKind("clip.mov"), "film");
  assert.equal(sheetKind("archive.tar.gz"), "zip");
  assert.equal(sheetKind("README"), "any");
  assert.equal(baseName("archive.tar.gz"), "archive.tar");
  assert.equal(baseName(".env"), ".env");
});

test("every count of things has a table with that many places, five at most", () => {
  for (const count of [0, 1, 2, 3, 4, 5, 6, 40]) {
    const table = tableFor(count);
    assert.equal(table.slots.length, Math.min(MAX_SHEETS, Math.max(1, count)));
  }
});
