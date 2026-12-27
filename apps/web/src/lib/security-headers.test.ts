import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { NextRequest } from "next/server";

import { config, middleware } from "../middleware";

const before = { APP_URL: process.env.APP_URL, SECURE_SITE: process.env.SECURE_SITE };

function setting(values: { APP_URL?: string; SECURE_SITE?: string }) {
  for (const key of ["APP_URL", "SECURE_SITE"] as const) {
    if (values[key] === undefined) delete process.env[key];
    else process.env[key] = values[key];
  }
}
afterEach(() => setting(before));

const visit = (path: string, init?: ConstructorParameters<typeof NextRequest>[1]) =>
  middleware(new NextRequest(`http://localhost:5487${path}`, init));
const csp = (response: Response) => response.headers.get("content-security-policy") ?? "";
const directive = (policy: string, name: string) =>
  policy
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name} `));

test("a site behind https gets HSTS from its settings at runtime", () => {
  setting({ APP_URL: "https://files.example.com" });
  assert.equal(visit("/login").headers.get("strict-transport-security"), "max-age=31536000");
  assert.equal(visit("/api/app/info").headers.get("strict-transport-security"), "max-age=31536000");
  setting({ APP_URL: "http://localhost:5487", SECURE_SITE: "true" });
  assert.equal(visit("/login").headers.get("strict-transport-security"), "max-age=31536000");
});

test("a site on plain http, or one that says it is not secure, gets no HSTS", () => {
  setting({ APP_URL: "http://nas.local:5487" });
  assert.equal(visit("/login").headers.get("strict-transport-security"), null);
  setting({});
  assert.equal(visit("/login").headers.get("strict-transport-security"), null);
  setting({ APP_URL: "https://files.example.com", SECURE_SITE: "false" });
  assert.equal(visit("/login").headers.get("strict-transport-security"), null);
});

test("a page only runs scripts of the app itself, with a new nonce for every answer", () => {
  const first = visit("/login");
  const script = directive(csp(first), "script-src");
  assert.match(script ?? "", /^script-src 'self' 'nonce-[A-Za-z0-9+/=]{20,}'$/);
  assert.notEqual(script, directive(csp(visit("/login")), "script-src"));
  // Next puts the nonce on its own scripts when it finds this header on the request.
  assert.equal(first.headers.get("x-middleware-request-content-security-policy"), csp(first));
  assert.ok(script?.includes(`'nonce-${first.headers.get("x-middleware-request-x-nonce")}'`));
});

test("no plugins, no other base address and no framing by other sites, on pages and on the API", () => {
  for (const path of ["/login", "/s/abc", "/api/app/info"]) {
    const policy = csp(visit(path));
    assert.equal(directive(policy, "object-src"), "object-src 'none'", path);
    assert.equal(directive(policy, "base-uri"), "base-uri 'self'", path);
    assert.equal(directive(policy, "frame-ancestors"), "frame-ancestors 'self'", path);
  }
});

test("an embed can still be put in a page on another site", () => {
  const policy = csp(visit("/e/abc"));
  assert.equal(directive(policy, "frame-ancestors"), undefined);
  assert.equal(directive(policy, "object-src"), "object-src 'none'");
});

test("a visitor cannot choose the nonce", () => {
  const response = visit("/login", {
    headers: { "x-nonce": "mine", "content-security-policy": "script-src 'nonce-mine'" },
  });
  assert.notEqual(response.headers.get("x-middleware-request-x-nonce"), "mine");
  assert.ok(!csp(response).includes("mine"));
});

test("a change from another site is still refused, and only on the API", () => {
  const evil = { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" } };
  assert.equal(visit("/api/files", evil).status, 403);
  assert.equal(visit("/login", evil).status, 200);
});

test("the middleware runs for pages and the API, not for the files of the build", () => {
  const matcher = new RegExp(`^${config.matcher[0]}$`);
  for (const path of ["/", "/login", "/files", "/s/abc", "/api/files/download", "/api/v1/files"])
    assert.ok(matcher.test(path), path);
  for (const path of ["/_next/static/chunks/a.js", "/_next/image"]) assert.ok(!matcher.test(path), path);
});
