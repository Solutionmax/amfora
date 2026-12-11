import assert from "node:assert/strict";
import { test } from "node:test";

import nextConfig from "../../next.config";

/**
 * /e/{id} is two things at one address: the file for everything that embeds or fetches it,
 * and a page for a person who opens the link in a browser. The file is the default, so a rule
 * that sends a request to the page must name a header only a browser sends, and must stand
 * aside for ?raw=1.
 */
interface Condition {
  type: string;
  key: string;
  value?: string;
}
interface Rewrite {
  source: string;
  destination: string;
  has?: Condition[];
  missing?: Condition[];
}

async function embedRewrites(): Promise<Rewrite[]> {
  const rewrites = await nextConfig.rewrites?.();
  const all = Array.isArray(rewrites)
    ? rewrites
    : [...(rewrites?.beforeFiles ?? []), ...(rewrites?.afterFiles ?? []), ...(rewrites?.fallback ?? [])];
  return (all as Rewrite[]).filter((rule) => rule.source.startsWith("/e/"));
}

/** Whether a request with these headers and query is sent to the page, the way Next reads the rules. */
async function opensPage(headers: Record<string, string>, query: Record<string, string> = {}): Promise<boolean> {
  const matches = (condition: Condition) => {
    const actual = condition.type === "header" ? headers[condition.key] : query[condition.key];
    // Next counts a header or a query parameter without a value as absent.
    if (!actual) return false;
    return condition.value === undefined || new RegExp(`^${condition.value}$`).test(actual);
  };
  return (await embedRewrites()).some((rule) => (rule.has ?? []).every(matches) && !(rule.missing ?? []).some(matches));
}

test("a link opened in a browser tab goes to the page", async () => {
  assert.equal(await opensPage({ "sec-fetch-dest": "document" }), true);
});

test("everything that embeds or fetches the file keeps getting the file", async () => {
  for (const destination of ["image", "video", "audio", "iframe", "embed", "object", "empty"]) {
    assert.equal(await opensPage({ "sec-fetch-dest": destination }), false, destination);
  }
});

test("a client that does not say what it wants gets the file", async () => {
  assert.equal(await opensPage({}), false);
  assert.equal(await opensPage({ "user-agent": "curl/8.5.0", accept: "*/*" }), false);
});

test("?raw=1 asks for the file, also from a browser tab", async () => {
  assert.equal(await opensPage({ "sec-fetch-dest": "document" }, { raw: "1" }), false);
  assert.equal(await opensPage({ rsc: "1" }, { raw: "1" }), false);
});

test("the page keeps its own address when the app refreshes it", async () => {
  assert.equal(await opensPage({ rsc: "1", "sec-fetch-dest": "empty" }), true);
});

test("the rules cover the embed address only and lead to the page behind it", async () => {
  const rules = await embedRewrites();

  assert.ok(rules.length > 0);
  for (const rule of rules) {
    assert.equal(rule.source, "/e/:id");
    assert.equal(rule.destination, "/e/:id/view");
    assert.ok(rule.has && rule.has.length > 0, "a rule without a condition would hide the file from everybody");
  }
});
