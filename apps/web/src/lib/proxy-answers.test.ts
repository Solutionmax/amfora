import assert from "node:assert/strict";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { NextRequest } from "next/server";

// What a route passes on to the API and back to the browser.
const route = (path: string) => import(pathToFileURL(join(process.cwd(), "src/app", path, "route.ts")).href);
const request = (address: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) =>
  new NextRequest(`http://localhost${address}`, init);

function mockApi(t: TestContext, answer: () => Response) {
  const calls: Array<{ url: URL; init: RequestInit }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({ url: new URL(url), init });
    return answer();
  });
  return calls;
}

test("the next page of the activity list asks the API for the lines after the last one", async (t) => {
  const calls = mockApi(t, () => Response.json({ events: [] }));
  const { GET } = await route("api/(proxy)/activity/[[...path]]");
  await GET(request("/api/activity?kind=share&cursor=evt_9&other=1"), { params: Promise.resolve({}) });
  assert.equal(calls[0].url.search, "?kind=share&cursor=evt_9");
});

test("an embed passes the asked part on, and the answer comes back as a stream with its headers", async (t) => {
  const sent = {
    "content-type": "video/mp4",
    "content-length": "4",
    "content-range": "bytes 4-7/100",
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=60",
    "content-security-policy": "sandbox",
    "x-internal": "stays here",
  };
  const calls = mockApi(t, () => new Response("part", { status: 206, headers: sent }));
  const { GET } = await route("e/[id]");
  const res = await GET(request("/e/f1", { headers: { range: "bytes=4-7", cookie: "token=abc" } }), {
    params: Promise.resolve({ id: "f1" }),
  });

  assert.equal(calls[0].url.pathname, "/embed/f1");
  assert.equal(new Headers(calls[0].init.headers).get("range"), "bytes=4-7");
  assert.equal(new Headers(calls[0].init.headers).get("cookie"), null);
  assert.equal(res.status, 206);
  for (const [name, value] of Object.entries(sent)) {
    assert.equal(res.headers.get(name), name === "x-internal" ? null : value, name);
  }
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(await res.text(), "part");
});

test("an embed that is gone is not kept, and says so with the status of the API", async (t) => {
  mockApi(t, () => Response.json({ error: "File not found." }, { status: 404 }));
  const { GET } = await route("e/[id]");
  const res = await GET(request("/e/f1"), { params: Promise.resolve({ id: "f1" }) });
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("cache-control"), null);
  assert.deepEqual(await res.json(), { error: "File not found." });
});

test("the link to a private file is never kept by the browser", async (t) => {
  mockApi(t, () => Response.json({ url: "https://storage.example.test/x", expiresIn: 60 }));
  const { GET } = await route("api/(proxy)/files/download-url");
  const res = await GET(request("/api/files/download-url?objectName=a"));
  assert.equal(res.headers.get("cache-control"), "no-store");
});

test("an upload without a file reaches the API, which says what is missing", async (t) => {
  const calls = mockApi(t, () => Response.json({ error: "No file uploaded" }, { status: 400 }));
  for (const path of ["app/background", "app/upload-logo", "users/avatar/upload"]) {
    const { POST } = await route(`api/(proxy)/${path}`);
    const res = await POST(request(`/api/${path}`, { method: "POST" }));
    assert.equal(res.status, 400, path);
  }
  assert.equal(calls.length, 3);
});

test("the check before an upload passes the size on", async (t) => {
  const calls = mockApi(t, () => Response.json({}));
  const { GET } = await route("api/(proxy)/app/check-upload");
  await GET(request("/api/app/check-upload?fileSize=12"));
  assert.equal(calls[0].url.search, "?fileSize=12");
});
