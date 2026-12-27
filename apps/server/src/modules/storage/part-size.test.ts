import assert from "node:assert/strict";
import { test } from "node:test";

import { partLength } from "./part-size";

const MB = 1024 * 1024;

test("the parts of a file add up to its size", () => {
  for (const size of [1, 5 * MB, 5 * MB + 1, 12 * MB, 60 * 1024 ** 3 + 7]) {
    let sum = 0;
    let part = 1;
    for (let length = partLength(size, part); length !== null; length = partLength(size, ++part)) sum += length;
    assert.equal(sum, size);
    assert.ok(part - 1 <= 10000, `${part - 1} parts`);
  }
});

test("every part is the part size, the last one is what is left", () => {
  assert.equal(partLength(12 * MB, 1), 5 * MB);
  assert.equal(partLength(12 * MB, 3), 2 * MB);
});

test("a part beyond the end of the file, or a part number that is none, has no length", () => {
  for (const part of [4, 0, -1, 1.5, NaN]) assert.equal(partLength(12 * MB, part), null, String(part));
  assert.equal(partLength(10 * MB, 3), null);
});
