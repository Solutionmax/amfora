import assert from "node:assert/strict";
import { test } from "node:test";

import {
  captureKind,
  captureUrl,
  countByKind,
  filterCaptures,
  formatDuration,
  lifetimeDays,
  linkState,
  newestCaptureOf,
  timeLeft,
} from "./capio";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = new Date("2026-12-14T12:00:00Z");
const at = (offset: number) => new Date(now.getTime() + offset).toISOString();

const capture = (name: string, extension: string, extra: Record<string, unknown> = {}) => ({
  id: `id-${name}`,
  name,
  extension,
  createdAt: at(-HOUR),
  sourceLabel: "MacBook Pro",
  keepAfterLink: false,
  link: null as null | { alias: string | null; createdAt: string; expiration: string | null },
  ...extra,
});

test("the kind follows the extension", () => {
  assert.equal(captureKind("png"), "screenshot");
  assert.equal(captureKind("JPG"), "screenshot");
  assert.equal(captureKind("gif"), "gif");
  assert.equal(captureKind(".GIF"), "gif");
  for (const ext of ["mp4", "mov", "webm", "MKV", "m4v"]) assert.equal(captureKind(ext), "recording", ext);
});

test("the link to copy is the one Capio hands out", () => {
  const origin = "https://files.example.com";
  assert.equal(captureUrl(origin, capture("Screenshot", "png")), `${origin}/e/id-Screenshot`);
  assert.equal(captureUrl(origin, capture("GIF", "gif")), `${origin}/e/id-GIF`);
  const link = { alias: "rec-1937", createdAt: at(-HOUR), expiration: at(6 * DAY) };
  assert.equal(captureUrl(origin, capture("Recording", "mp4", { link })), `${origin}/s/rec-1937`);
  assert.equal(captureUrl(origin, capture("Recording", "mp4")), null);
});

test("an open link tells how much of its life is left", () => {
  const link = { alias: "a", createdAt: at(-DAY), expiration: at(6 * DAY) };
  const open = linkState(capture("a", "png", { link }), now);
  assert.equal(open.state, "open");
  assert.ok(open.state === "open" && Math.abs((open.fraction ?? 0) - 6 / 7) < 1e-9);
  assert.equal(open.state === "open" && open.leftMs, 6 * DAY);

  const endless = linkState(capture("b", "png", { link: { ...link, expiration: null } }), now);
  assert.deepEqual(endless, { state: "open", leftMs: null, fraction: null });
});

test("after the link: ended, or kept when the owner chose so", () => {
  const ended = { alias: "a", createdAt: at(-8 * DAY), expiration: at(-DAY) };
  assert.deepEqual(linkState(capture("a", "png", { link: ended }), now), { state: "ended" });
  assert.deepEqual(linkState(capture("a", "png"), now), { state: "ended" });
  assert.deepEqual(linkState(capture("a", "png", { keepAfterLink: true }), now), { state: "kept" });
  // A kept capture whose link is still open shows the open link.
  const open = { alias: "a", createdAt: at(-DAY), expiration: at(DAY) };
  assert.equal(linkState(capture("a", "png", { link: open, keepAfterLink: true }), now).state, "open");
});

test("time left reads as days and hours, then hours, then minutes", () => {
  assert.deepEqual(timeLeft(6 * DAY + 23 * HOUR + 59 * 60_000), { unit: "days", days: 6, hours: 23 });
  assert.deepEqual(timeLeft(19 * HOUR + 30 * 60_000), { unit: "hours", hours: 19 });
  assert.deepEqual(timeLeft(13 * 60_000), { unit: "minutes", minutes: 13 });
  assert.deepEqual(timeLeft(5_000), { unit: "minutes", minutes: 1 });
});

test("the lifetime of a link in days", () => {
  assert.equal(lifetimeDays({ alias: null, createdAt: at(0), expiration: at(7 * DAY) }), 7);
  assert.equal(lifetimeDays({ alias: null, createdAt: at(0), expiration: at(7 * DAY - 5 * 60_000) }), 7);
  assert.equal(lifetimeDays({ alias: null, createdAt: at(0), expiration: null }), null);
  assert.equal(lifetimeDays({ alias: null, createdAt: at(0), expiration: at(HOUR) }), null);
  assert.equal(lifetimeDays(null), null);
});

test("filters and counts per kind, search by name", () => {
  const all = [
    capture("Screenshot 21.14", "png"),
    capture("Recording 19.37", "mp4"),
    capture("GIF 12 Dec", "gif"),
    capture("Screenshot 18.05", "png"),
  ];
  assert.deepEqual(countByKind(all), { all: 4, screenshot: 2, recording: 1, gif: 1 });
  assert.deepEqual(
    filterCaptures(all, "screenshot", "").map((c) => c.name),
    ["Screenshot 21.14", "Screenshot 18.05"]
  );
  assert.deepEqual(
    filterCaptures(all, "all", " 18.0 ").map((c) => c.name),
    ["Screenshot 18.05"]
  );
  assert.deepEqual(filterCaptures(all, "recording", "screenshot"), []);
});

test("the newest capture of a key", () => {
  const all = [capture("new", "png", { sourceLabel: "Studio iMac" }), capture("old", "png")];
  assert.equal(newestCaptureOf({ name: "MacBook Pro" }, 1, all)?.name, "new");
  assert.equal(newestCaptureOf({ name: "MacBook Pro" }, 2, all)?.name, "old");
  assert.equal(newestCaptureOf({ name: "Laptop" }, 2, all), null);
  assert.equal(newestCaptureOf({ name: "Laptop" }, 1, []), null);
});

test("durations of recordings", () => {
  assert.equal(formatDuration(42.2), "0:42");
  assert.equal(formatDuration(117), "1:57");
  assert.equal(formatDuration(0), null);
  assert.equal(formatDuration(Number.NaN), null);
  assert.equal(formatDuration(Number.POSITIVE_INFINITY), null);
});
