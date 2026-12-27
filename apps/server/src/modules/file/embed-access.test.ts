import assert from "node:assert/strict";
import { test } from "node:test";

import { embedLifetime, isPubliclyEmbeddable } from "./embed-access";

const now = new Date("2026-09-16T12:00:00Z");
const open = { expiration: null, views: 0, security: { password: null, maxViews: null } };

test("a file that is in no share at all is not embeddable", () => {
  assert.equal(isPubliclyEmbeddable([], now), false);
});

test("a file in an open share is embeddable", () => {
  assert.equal(isPubliclyEmbeddable([open], now), true);
});

test("a password protected share does not make a file embeddable", () => {
  assert.equal(isPubliclyEmbeddable([{ ...open, security: { password: "hash", maxViews: null } }], now), false);
});

test("an expired share does not make a file embeddable", () => {
  const expired = { ...open, expiration: new Date("2026-09-15T12:00:00Z") };
  assert.equal(isPubliclyEmbeddable([expired], now), false);
});

test("a share that has not expired yet still counts", () => {
  const future = { ...open, expiration: new Date("2026-09-17T12:00:00Z") };
  assert.equal(isPubliclyEmbeddable([future], now), true);
});

test("a share at its view limit does not make a file embeddable", () => {
  const spent = { ...open, views: 5, security: { password: null, maxViews: 5 } };
  assert.equal(isPubliclyEmbeddable([spent], now), false);
});

test("a share below its view limit does not count either: an embed is not a counted view", () => {
  const left = { ...open, views: 4, security: { password: null, maxViews: 5 } };
  assert.equal(isPubliclyEmbeddable([left], now), false);
});

test("one open share is enough even when another is locked", () => {
  const locked = { ...open, security: { password: "hash", maxViews: null } };
  assert.equal(isPubliclyEmbeddable([locked, open], now), true);
});

test("a share with no security row at all counts as open", () => {
  assert.equal(isPubliclyEmbeddable([{ expiration: null, views: 0, security: null }], now), true);
});

test("the lifetime of an embed is that of the open share that lasts longest", () => {
  const made = new Date("2026-09-10T12:00:00Z");
  const soon = { ...open, createdAt: made, expiration: new Date("2026-09-17T12:00:00Z") };
  const later = { ...open, createdAt: made, expiration: new Date("2026-09-20T12:00:00Z") };
  const expired = { ...open, createdAt: made, expiration: new Date("2026-09-15T12:00:00Z") };

  assert.equal(embedLifetime([], now), null);
  assert.equal(embedLifetime([expired], now), null);
  assert.deepEqual(embedLifetime([soon, later, expired], now), { sharedAt: made, expiresAt: later.expiration });
  // One share without an end date keeps the file up for good.
  assert.deepEqual(embedLifetime([soon, { ...open, createdAt: made }], now), { sharedAt: made, expiresAt: null });
});
