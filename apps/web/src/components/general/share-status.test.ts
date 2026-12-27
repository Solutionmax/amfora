import assert from "node:assert/strict";
import { test } from "node:test";

import { linkStatus } from "./share-status";

test("link status follows the same rules as the old tags", () => {
  assert.equal(linkStatus({ expiration: null }), "neverExpires");
  assert.equal(linkStatus({ expiration: new Date(Date.now() + 86_400_000).toISOString() }), "active");
  assert.equal(linkStatus({ expiration: new Date(Date.now() - 1000).toISOString() }), "expired");
  assert.equal(linkStatus({ expiration: null, isActive: false }), "inactive");
});

test("a share is used up when its views have reached the limit, and expired goes before that", () => {
  const past = new Date(Date.now() - 1000).toISOString();
  const share = (views: number, maxViews: number | null) => ({ expiration: null, views, security: { maxViews } });
  assert.equal(linkStatus(share(2, 2)), "usedUp");
  assert.equal(linkStatus(share(1, 2)), "neverExpires");
  assert.equal(linkStatus(share(5, null)), "neverExpires");
  assert.equal(linkStatus({ ...share(2, 2), expiration: past }), "expired");
});
