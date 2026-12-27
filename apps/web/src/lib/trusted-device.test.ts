import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { NextRequest } from "next/server";

import { POST } from "@/app/api/(proxy)/auth/login/route";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** The cookie header the sign in route hands to the API for a browser that sends these cookies. */
async function passedOn(cookie: string): Promise<string | null> {
  let sent: string | null = "not called";
  globalThis.fetch = async (_url, init) => {
    sent = new Headers(init?.headers).get("cookie");
    return new Response("{}", { status: 200 });
  };
  await POST(
    new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { cookie, "content-type": "application/json", origin: "http://localhost:3000", host: "localhost:3000" },
      body: "{}",
    })
  );
  return sent;
}

test("signing in passes on the cookie of a remembered device, and no other", async () => {
  const device = "a1".repeat(32);
  assert.equal(await passedOn(`token=old-session; trusted-device=${device}; other=1`), `trusted-device=${device}`);
  assert.equal(await passedOn("token=old-session"), null);
  assert.equal(await passedOn("trusted-device=something-else"), null);
});
