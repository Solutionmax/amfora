import assert from "node:assert/strict";
import { test } from "node:test";

import { searchSettings, type SearchEntry } from "./search";

const ENTRIES: SearchEntry[] = [
  { part: "email", label: "Send email", where: "Email" },
  { part: "email", label: "SMTP server", where: "Email" },
  { part: "sign-in", label: "Shortest password", where: "Sign in" },
  { part: "sign-in", label: "Sign in with a password", where: "Sign in" },
  { part: "email", label: "Sender name", where: "Email" },
  { part: "customization", label: "Footer line", where: "Customization" },
  { part: "general", label: "Footer", where: "General" },
  { part: "sign-in", label: "Sign in with a password", where: "Sign in" },
];

test("finds a setting by any word of its name, starts first", () => {
  assert.deepEqual(
    searchSettings(ENTRIES, "pass").map((entry) => entry.label),
    ["Shortest password", "Sign in with a password"]
  );
  assert.deepEqual(
    searchSettings(ENTRIES, "send").map((entry) => entry.label),
    ["Send email", "Sender name"]
  );
});

test("every typed word has to match, case and accents left aside", () => {
  assert.deepEqual(
    searchSettings(ENTRIES, "FOOTER  líne").map((entry) => entry.part),
    ["customization"]
  );
  assert.deepEqual(searchSettings(ENTRIES, "   "), []);
  assert.deepEqual(searchSettings(ENTRIES, "nothing like it"), []);
});

test("a label shows once and the list is short", () => {
  assert.equal(searchSettings(ENTRIES, "sign").filter((entry) => entry.label === "Sign in with a password").length, 1);
  assert.equal(searchSettings(ENTRIES, "e", 3).length, 3);
});
