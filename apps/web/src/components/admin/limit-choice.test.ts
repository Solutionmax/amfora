import assert from "node:assert/strict";
import { test } from "node:test";

import { bytesToGb, gbToBytes, GIB } from "./limit-choice";

test("gigabytes typed become bytes, with a comma or a point", () => {
  assert.equal(gbToBytes("100"), 100 * GIB);
  assert.equal(gbToBytes(" 2,5 "), 2.5 * GIB);
  assert.equal(bytesToGb(50 * GIB), "50");
  assert.equal(bytesToGb(1.256 * GIB), "1.26");
});

test("nothing, zero, words and absurd sizes are refused", () => {
  for (const text of ["", "0", "-3", "abc", "2e9"]) assert.equal(gbToBytes(text), null, text);
});
