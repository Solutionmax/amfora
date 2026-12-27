import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";

import * as authorize from "@/app/api/(proxy)/auth/providers/[provider]/authorize/route";
import * as callback from "@/app/api/(proxy)/auth/providers/[provider]/callback/route";
import * as manage from "@/app/api/(proxy)/auth/providers/manage/[id]/route";
import * as device from "@/app/api/(proxy)/auth/trusted-devices/[id]/route";

type Handler = (request: NextRequest, context: { params: Promise<never> }) => Promise<unknown>;

const ROUTES: Array<[string, Handler, string]> = [
  ["GET", authorize.GET as Handler, "/auth/providers/"],
  ["GET", callback.GET as Handler, "/auth/providers/"],
  ["PUT", manage.PUT as Handler, "/auth/providers/"],
  ["DELETE", manage.DELETE as Handler, "/auth/providers/"],
  ["DELETE", device.DELETE as Handler, "/auth/trusted-devices/"],
];

test("a part of the address of a sign in route never reaches another API path", async (t) => {
  let asked = "";
  t.mock.method(globalThis, "fetch", async (url: string | URL) => {
    asked = String(url);
    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  });
  for (const [method, handler, home] of ROUTES) {
    for (const value of ["../../users", "..", "x?admin=1", "x#y"]) {
      const request = new NextRequest("http://localhost/api/test", {
        method,
        body: method === "PUT" ? "{}" : undefined,
      });
      await handler(request, { params: Promise.resolve({ id: value, provider: value } as never) });
      const url = new URL(asked);
      assert.ok(url.pathname.startsWith(home), `${method} ${value}: ${asked}`);
      assert.equal(url.search + url.hash, "", asked);
    }
  }
});
