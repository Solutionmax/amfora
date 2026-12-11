import assert from "node:assert/strict";
import { test } from "node:test";

import { isSecureSite } from "./env";

test("without SECURE_SITE an https APP_URL makes the site secure", () => {
  assert.equal(isSecureSite({ APP_URL: "https://share.example.com" }), true);
  assert.equal(isSecureSite({ APP_URL: " HTTPS://share.example.com " }), true);
});

test("without SECURE_SITE an http or missing APP_URL is not secure", () => {
  assert.equal(isSecureSite({ APP_URL: "http://localhost:5487" }), false);
  assert.equal(isSecureSite({}), false);
});

test("an explicit SECURE_SITE wins over APP_URL", () => {
  assert.equal(isSecureSite({ SECURE_SITE: "false", APP_URL: "https://share.example.com" }), false);
  assert.equal(isSecureSite({ SECURE_SITE: "true", APP_URL: "http://192.168.1.5:5487" }), true);
});
