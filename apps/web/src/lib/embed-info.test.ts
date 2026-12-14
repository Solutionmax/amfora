import assert from "node:assert/strict";
import { test } from "node:test";

import { formatDuration, parseEmbedInfo } from "./embed-info";

test("a complete answer is taken over, and only the fields the page shows", () => {
  const info = parseEmbedInfo({ name: "harbour.png", size: 912345, kind: "image", objectName: "owner/harbour.png" });

  assert.deepEqual(info, { name: "harbour.png", size: 912345, kind: "image", sharedAt: null, expiresAt: null });

  const until = "2026-12-18T10:00:00.000Z";
  const dated = parseEmbedInfo({
    name: "harbour.png",
    size: 1,
    kind: "image",
    sharedAt: "yesterday",
    expiresAt: until,
  });
  assert.equal(dated?.expiresAt, until);
  assert.equal(dated?.sharedAt, null);
});

test("an answer that is not about an embeddable file is refused", () => {
  const good = { name: "harbour.png", size: 10, kind: "image" };

  for (const bad of [
    null,
    "harbour.png",
    { error: "File not found." },
    { ...good, name: "" },
    { ...good, name: 7 },
    { ...good, size: "10" },
    { ...good, size: -1 },
    { ...good, size: Number.NaN },
    { ...good, kind: "document" },
  ]) {
    assert.equal(parseEmbedInfo(bad), null, JSON.stringify(bad));
  }
});

test("a length reads as minutes and seconds, with hours only when there are any", () => {
  assert.equal(formatDuration(4.2), "0:04");
  assert.equal(formatDuration(59.6), "1:00");
  assert.equal(formatDuration(750), "12:30");
  assert.equal(formatDuration(3725), "1:02:05");
});

test("a length that is not known reads as nothing", () => {
  assert.equal(formatDuration(Number.POSITIVE_INFINITY), "");
  assert.equal(formatDuration(Number.NaN), "");
  assert.equal(formatDuration(-1), "");
});
