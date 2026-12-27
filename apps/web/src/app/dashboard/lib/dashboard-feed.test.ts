import assert from "node:assert/strict";
import { test } from "node:test";

import { comingUp, todayEvents, whenItEnds } from "./dashboard-feed";

const NOW = new Date(2026, 11, 11, 15, 0);
const at = (days: number, hours = 0) => new Date(NOW.getTime() + days * 86_400_000 + hours * 3_600_000).toISOString();

test("today shows what others did today, newest first, and stops at the limit", () => {
  const events = [
    { action: "share.downloaded", createdAt: at(0, -1) },
    { action: "account.signed_in", createdAt: at(0, -2) },
    { action: "share.opened", createdAt: at(0, -3) },
    { action: "receive.files_received", createdAt: at(0, -4) },
    { action: "share.opened", createdAt: at(-1) },
  ];
  assert.deepEqual(
    todayEvents(events, NOW).map((event) => event.action),
    ["share.downloaded", "share.opened", "receive.files_received"]
  );
  assert.equal(todayEvents(events, NOW, 1).length, 1);
});

test("coming up lists links that end within ten days, soonest first, without paused, ended or used up ones", () => {
  const shares = [
    { id: "a", name: "Holiday photos", expiration: at(1), views: 31 },
    { id: "b", name: "Press", expiration: at(20), views: 4 },
    { id: "c", name: "Ended", expiration: at(-1), views: 2 },
    { id: "d", name: "Forever", expiration: null, views: 9 },
    { id: "e", name: "Used up", expiration: at(1), views: 2, security: { maxViews: 2 } },
  ];
  const links = [
    { id: "r", name: "Wedding photos", expiration: at(9), isActive: true, files: [1, 2, 3] },
    { id: "p", name: "Paused", expiration: at(2), isActive: false, files: [] },
  ];
  const items = comingUp(shares, links, NOW);
  assert.deepEqual(
    items.map((item) => [item.kind, item.id, item.count]),
    [
      ["share", "a", 31],
      ["receive", "r", 3],
    ]
  );
});

test("an end reads as today, tomorrow or a date", () => {
  assert.equal(whenItEnds(new Date(2026, 11, 11, 23, 0), NOW), "today");
  assert.equal(whenItEnds(new Date(2026, 11, 12, 9, 0), NOW), "tomorrow");
  assert.equal(whenItEnds(new Date(2026, 11, 20, 9, 0), NOW), "date");
});
