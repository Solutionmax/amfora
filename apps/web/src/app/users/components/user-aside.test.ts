import assert from "node:assert/strict";
import { test } from "node:test";

import { storageParts } from "./user-aside";

const GB = 1024 ** 3;
const base = {
  ownLimitBytes: null,
  groupLimitBytes: null,
  defaultLimitBytes: 50 * GB,
  limitSource: "default" as const,
};

test("files, shares, received and free add up to the limit", () => {
  const parts = storageParts({
    ...base,
    usedBytes: 20 * GB,
    sharedBytes: 6 * GB,
    receivedBytes: 4 * GB,
    limitBytes: 50 * GB,
  });
  assert.deepEqual(
    parts.map((part) => [part.key, part.bytes / GB, Math.round(part.percent)]),
    [
      ["own", 10, 20],
      ["shared", 6, 12],
      ["received", 4, 8],
      ["free", 30, 60],
    ]
  );
});

test("without a limit there is no free part, and parts never go below zero", () => {
  const parts = storageParts({
    ...base,
    usedBytes: 5 * GB,
    sharedBytes: 9 * GB,
    receivedBytes: 1 * GB,
    limitBytes: null,
  });
  assert.deepEqual(
    parts.map((part) => [part.key, part.bytes / GB]),
    [
      ["own", 0],
      ["shared", 4],
      ["received", 1],
    ]
  );
});
