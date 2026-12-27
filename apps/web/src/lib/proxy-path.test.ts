import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { NextRequest } from "next/server";

import { pathSegment } from "./path-segment";

/**
 * Next decodes the parts of an address before a route gets them, so "..%2F" arrives as "../". Every
 * route that sends a part on to the API is called here with such values: the request must stay
 * below the path it was meant for.
 */
const API_DIR = join(process.cwd(), "src/app/api");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
const HOSTILE = ["../../climbed", "..", "x/../../climbed", "x?climbed=1", "x#climbed", "..\\climbed"];

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return entry === "route.ts" && full.includes("[") ? [full] : [];
  });
}

const routes = [...routeFiles(API_DIR), join(process.cwd(), "src/app/e/[id]/route.ts")];

/** The route's own parameter names with the hostile value in each; a catch-all gets a list. */
function paramsFor(file: string, value: string) {
  const names = [...file.matchAll(/\[(\[?)(\.\.\.)?(\w+)\]/g)];
  return Object.fromEntries(names.map(([, , rest, name]) => [name, rest ? [value, value] : value]));
}

test("dots alone and separators never leave their part of a path", () => {
  assert.equal(pathSegment(".."), "-");
  assert.equal(pathSegment("a/../b?c#d"), "a%2F..%2Fb%3Fc%23d");
  assert.equal(pathSegment("cm4x_y-1"), "cm4x_y-1");
});

test("no route lets a part of the address climb to another API path", async (t) => {
  const asked: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request) => {
    asked.push(String(url instanceof Request ? url.url : url));
    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  });
  t.mock.method(console, "error", () => undefined);

  const escaped = new Set<string>();
  for (const file of routes) {
    const route = await import(pathToFileURL(file).href);
    // How deep the API path goes for an ordinary value: a hostile one may not make it shorter.
    for (const method of METHODS.filter((name) => route[name])) {
      const depths: number[] = [];
      for (const value of ["plain", ...HOSTILE]) {
        asked.length = 0;
        const send = (body?: BodyInit) =>
          route[method](new NextRequest("http://localhost/api/test", { method, body }), {
            params: Promise.resolve(paramsFor(file, value)),
          });
        // A route for a picture reads a form and refuses JSON.
        await send(method === "GET" ? undefined : "{}").catch(() => send(new FormData()));
        for (const address of asked) {
          const url = new URL(address);
          const depth = url.pathname.split("/").length;
          if (value === "plain") depths.push(depth);
          const isOut = !depths.includes(depth) || /climbed/.test(url.search + url.hash);
          if (isOut) escaped.add(`${method} ${relative(process.cwd(), file)}`);
        }
      }
    }
  }
  assert.deepEqual([...escaped].sort(), []);
});
