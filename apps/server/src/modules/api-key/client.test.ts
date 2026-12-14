import assert from "node:assert/strict";
import { test } from "node:test";

import { clientUpdate, recogniseClient, type StoredClient } from "./client";

const NOTHING: StoredClient = {
  client: null,
  clientVersion: null,
  clientPlatform: null,
  clientDevice: null,
  clientSeenAt: null,
};

test("Capio is recognised by its product token, with version and platform", () => {
  assert.deepEqual(recogniseClient("Capio/0.9.0 (macOS)"), {
    client: "capio",
    version: "0.9.0",
    platform: "macOS",
    device: null,
  });
  assert.deepEqual(recogniseClient("Capio/1.2.0-beta.3 (Linux)", "studio-pc"), {
    client: "capio",
    version: "1.2.0-beta.3",
    platform: "Linux",
    device: "studio-pc",
  });
  // The first part of the comment is the platform.
  assert.equal(recogniseClient("Capio/0.9.0 (macOS 15.2; arm64)")?.platform, "macOS 15.2");
  assert.deepEqual(recogniseClient("Capio/"), { client: "capio", version: null, platform: null, device: null });
});

test("only a User-Agent that starts with Capio/ counts", () => {
  for (const agent of [
    "Mozilla/5.0 Capio/0.9.0 (macOS)",
    "capio/0.9.0 (macOS)",
    "Capio 0.9.0",
    " Capio/0.9.0",
    "curl/8.5.0",
    "",
    undefined,
    null,
    42,
    ["Capio/0.9.0 (macOS)"],
  ]) {
    assert.equal(recogniseClient(agent, "MacBook Pro"), null, String(agent));
  }
});

test("everything is cut to plain characters and short lengths", () => {
  const hostile = recogniseClient(
    `Capio/0.9.0<script>alert(1)</script>${"9".repeat(50)} (mac<b>OS</b>\u0000\u202e;x)`,
    `Anna\u0007's <img src=x onerror=alert(1)> MacBook\u202e Pro\r\n${"x".repeat(200)}`
  );
  assert.ok(hostile?.version && hostile.platform && hostile.device);
  assert.match(hostile.version, /^[0-9A-Za-z.+-]{1,20}$/);
  assert.match(hostile.platform, /^[0-9A-Za-z ._-]{1,30}$/);
  assert.equal(Array.from(hostile.device).length, 60);
  assert.match(hostile.device, /^Anna's img srcx onerroralert\(1\) MacBook Pro x+$/);

  const seen = recogniseClient("Capio/0.9.0;rm -rf (mac<b>OS</b>\u0000\u202e\t11;x)", "Studio\u0000\u202e\u200b iMac");
  assert.equal(seen?.version, "0.9.0rm");
  assert.equal(seen?.platform, "macbOSb 11");
  assert.equal(seen?.device, "Studio iMac");
  assert.equal(recogniseClient(`Capio/${"1".repeat(40)} (${"L".repeat(80)})`)?.version, "1".repeat(20));
  assert.equal(recogniseClient(`Capio/1 (${"L".repeat(80)})`)?.platform, "L".repeat(30));
  // Nothing usable left: no value rather than an empty one.
  assert.equal(recogniseClient("Capio/<> (;)", "\u0000\u202e<>")?.device, null);
  assert.equal(recogniseClient("Capio/<> (;)")?.version, null);
});

test("a device name sent as UTF-8 is read as UTF-8, other scripts are kept", () => {
  const utf8AsLatin1 = Buffer.from("Émile’s Mac", "utf8").toString("latin1");
  assert.equal(recogniseClient("Capio/1", utf8AsLatin1)?.device, "Émile’s Mac");
  assert.equal(recogniseClient("Capio/1", "Café")?.device, "Café");
  assert.equal(recogniseClient("Capio/1", "工作室 iMac")?.device, "工作室 iMac");
});

test("the key is only written when something changed, and the first sighting is kept", () => {
  const now = new Date("2026-12-13T21:12:00Z");
  const seen = recogniseClient("Capio/0.9.0 (macOS)", "MacBook Pro")!;

  const first = clientUpdate(NOTHING, seen, now);
  assert.deepEqual(first, {
    client: "capio",
    clientVersion: "0.9.0",
    clientPlatform: "macOS",
    clientDevice: "MacBook Pro",
    clientSeenAt: now,
  });

  const stored = { ...NOTHING, ...first } as StoredClient;
  assert.equal(clientUpdate(stored, seen, new Date()), null);
  // No device name this time: the stored one stays, so nothing changes.
  assert.equal(clientUpdate(stored, recogniseClient("Capio/0.9.0 (macOS)")!, new Date()), null);

  const later = new Date("2026-12-20T08:00:00Z");
  const upgraded = clientUpdate(stored, recogniseClient("Capio/1.0.0 (macOS)")!, later);
  assert.equal(upgraded?.clientVersion, "1.0.0");
  assert.equal(upgraded?.clientDevice, "MacBook Pro");
  assert.equal(upgraded?.clientSeenAt, now);
});
