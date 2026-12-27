import assert from "node:assert/strict";
import { test } from "node:test";

import { parseRange } from "./object-range";

test("one piece of a file, from the front, the middle or the end", () => {
  assert.deepEqual(parseRange("bytes=0-", 100), { start: 0, end: 99 });
  assert.deepEqual(parseRange("bytes=10-19", 100), { start: 10, end: 19 });
  assert.deepEqual(parseRange("bytes=90-500", 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange("bytes=-10", 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange("bytes=-500", 100), { start: 0, end: 99 });
});

test("a piece behind the end is not there", () => {
  for (const header of ["bytes=100-", "bytes=500-600", "bytes=-0"]) assert.equal(parseRange(header, 100), "outside");
  assert.equal(parseRange("bytes=0-", 0), "outside");
});

test("no header, or one that makes no sense here, gives the whole file", () => {
  for (const header of [undefined, "", "bytes=", "bytes=-", "bytes=a-b", "bytes=9-3", "bytes=0-1,5-6", "items=0-1"]) {
    assert.equal(parseRange(header, 100), null, header);
  }
});
