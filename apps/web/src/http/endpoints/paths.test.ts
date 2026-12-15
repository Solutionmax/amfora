import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

// The browser resolves a path without a leading slash against the page it is on, so
// `api/config/update/bulk` sent from /settings/storage lands on /settings/api/... and fails.
test("every endpoint calls the API by an absolute path", () => {
  const dir = __dirname;
  const call = /apiInstance\.(?:get|post|put|patch|delete|head|options)\(\s*[`'"]([^`'"]*)/g;
  const relative: string[] = [];
  let calls = 0;

  for (const entry of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (!entry.endsWith(".ts") || entry.endsWith(".test.ts")) continue;
    for (const [, path] of readFileSync(join(dir, entry), "utf8").matchAll(call)) {
      calls++;
      if (!path.startsWith("/")) relative.push(`${entry}: ${path}`);
    }
  }

  assert.ok(calls > 50, `expected to find the endpoint calls, found ${calls}`);
  assert.deepEqual(relative, []);
});
