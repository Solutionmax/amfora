import assert from "node:assert/strict";
import { test } from "node:test";

import { clientHeaders } from "./client-headers";

test("the app's name and computer are passed on, cut to length", () => {
  const headers = new Headers({
    "user-agent": "Capio/0.9.0 (macOS)",
    "x-capio-device": "MacBook Pro",
    cookie: "token=abc",
    "x-forwarded-for": "10.0.0.1",
  });
  assert.deepEqual(clientHeaders(headers), { "user-agent": "Capio/0.9.0 (macOS)", "x-capio-device": "MacBook Pro" });

  const long = clientHeaders(new Headers({ "user-agent": "a".repeat(1000), "x-capio-device": "b".repeat(1000) }));
  assert.equal(long["user-agent"].length, 256);
  assert.equal(long["x-capio-device"].length, 200);
});

test("missing headers are left out", () => {
  assert.deepEqual(clientHeaders(new Headers()), {});
  assert.deepEqual(clientHeaders(new Headers({ "user-agent": "curl/8.5.0" })), { "user-agent": "curl/8.5.0" });
});
