import assert from "node:assert/strict";
import { test } from "node:test";

import { whenOf } from "./when";

const now = new Date(2026, 11, 11, 15, 30);
const at = (month: number, day: number, hour = 9, year = 2026) => new Date(year, month, day, hour).toISOString();

test("no sign in, or a broken date, reads as never", () => {
  assert.equal(whenOf(null, now).kind, "never");
  assert.equal(whenOf("not a date", now).kind, "never");
});

test("now, today, yesterday and a day", () => {
  assert.equal(whenOf(new Date(2026, 11, 11, 15, 27).toISOString(), now).kind, "now");
  assert.equal(whenOf(at(11, 11, 0), now).kind, "today");
  assert.equal(whenOf(at(11, 10, 23), now).kind, "yesterday");
  assert.deepEqual(whenOf(at(11, 8), now), { kind: "day", at: new Date(at(11, 8)), sameYear: true });
  assert.equal((whenOf(at(11, 8, 9, 2025), now) as { sameYear: boolean }).sameYear, false);
});
