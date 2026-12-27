import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { after, before, beforeEach, test } from "node:test";

import apiInstance from "../config/api";
import { downloadUrlCache } from "./download-url-cache";

const SECRET_WORD = "żółw 50% ok";
let server: Server;
let expiresIn = 3600;
let seen: Array<{ url: string; password?: string }> = [];
const previous = { baseURL: apiInstance.defaults.baseURL, adapter: apiInstance.defaults.adapter };

before(async () => {
  server = createServer((request, response) => {
    seen = [...seen, { url: request.url!, password: request.headers["x-share-password"] as string | undefined }];
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ url: `https://storage.example.test/${seen.length}`, expiresIn }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  apiInstance.defaults.baseURL = `http://127.0.0.1:${address.port}`;
  apiInstance.defaults.adapter = "http";
});

after(async () => {
  Object.assign(apiInstance.defaults, previous);
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  seen = [];
});

test("a password with any character reaches the server, and stays out of the address", async () => {
  await downloadUrlCache.getCachedDownloadUrl("u/a.txt", { headers: { "x-share-password": SECRET_WORD } });
  assert.equal(decodeURIComponent(seen[0].password ?? ""), SECRET_WORD);
  assert.doesNotMatch(seen[0].url, /password|50/);
});

test("a link is used again for as long as it lives, not longer", async () => {
  expiresIn = 3600;
  const first = await downloadUrlCache.getCachedDownloadUrl("u/long.txt");
  assert.equal(await downloadUrlCache.getCachedDownloadUrl("u/long.txt"), first);
  expiresIn = 30;
  const short = await downloadUrlCache.getCachedDownloadUrl("u/short.txt");
  assert.notEqual(await downloadUrlCache.getCachedDownloadUrl("u/short.txt"), short);
});
