import assert from "node:assert/strict";
import { test } from "node:test";

import nextConfig from "../../next.config";

/** Where the bare address sends a visitor, with or without the session cookie, the way Next reads the rules. */
async function homeGoesTo(cookies: Record<string, string>): Promise<string[]> {
  const rules = (await nextConfig.redirects?.()) ?? [];
  const present = (condition: { type: string; key?: string }) =>
    condition.type === "cookie" && Boolean(condition.key && cookies[condition.key]);
  return rules
    .filter((rule) => rule.source === "/")
    .filter((rule) => (rule.has ?? []).every(present) && !(rule.missing ?? []).some(present))
    .map((rule) => rule.destination);
}

test("the bare address sends a signed in visitor to the dashboard and anyone else to sign in", async () => {
  assert.deepEqual(await homeGoesTo({ token: "a-session" }), ["/dashboard"]);
  assert.deepEqual(await homeGoesTo({}), ["/login"]);
  assert.deepEqual(await homeGoesTo({ "trusted-device": "x" }), ["/login"]);
});

test("the redirects are never permanent: a browser must not remember where it went once", async () => {
  const rules = (await nextConfig.redirects?.()) ?? [];
  assert.ok(rules.length > 0);
  for (const rule of rules) assert.equal("permanent" in rule && rule.permanent, false);
});
