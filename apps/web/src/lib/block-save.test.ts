import assert from "node:assert/strict";
import { test } from "node:test";

import {
  blockKeyAction,
  blockState,
  blockWrites,
  changedKeys,
  changeSides,
  isNoAnswer,
  onePerBlock,
  rebaseValues,
  writeThenRefresh,
} from "./block-save";

const stored = { shareDefaultExpiryDays: "7", shareMaxExpiryDays: "30", trashRetentionDays: "30" };
const linkLifetime = ["shareDefaultExpiryDays", "shareMaxExpiryDays"];
const cleanUp = ["trashRetentionDays"];

test("a block counts only its own fields that differ from what is stored", () => {
  const current = { ...stored, shareMaxExpiryDays: "60", trashRetentionDays: "45" };

  assert.deepEqual(changedKeys(linkLifetime, current, stored), ["shareMaxExpiryDays"]);
  assert.deepEqual(changedKeys(cleanUp, current, stored), ["trashRetentionDays"]);
  assert.deepEqual(changedKeys(linkLifetime, stored, stored), []);
});

test("a missing value counts as empty, so a field nobody filled in is not a change", () => {
  assert.deepEqual(changedKeys(["smtpHost"], {}, { smtpHost: "" }), []);
  assert.deepEqual(changedKeys(["smtpHost"], { smtpHost: "" }, {}), []);
  assert.deepEqual(changedKeys(["smtpHost"], { smtpHost: "mail" }, {}), ["smtpHost"]);
});

test("saving one block sends only that block's changed keys, never another block's edits", () => {
  const current = { ...stored, shareMaxExpiryDays: "60", trashRetentionDays: "45" };

  assert.deepEqual(blockWrites(linkLifetime, current, stored), [{ key: "shareMaxExpiryDays", value: "60" }]);
  assert.deepEqual(blockWrites(cleanUp, current, stored), [{ key: "trashRetentionDays", value: "45" }]);
});

test("the writes are in stored form, and a value that stores the same is not sent", () => {
  const toSeconds = (key: string, value: string) => (key === "loginBlockDuration" ? String(Number(value) * 60) : value);
  const raw = { loginBlockDuration: "900", maxLoginAttempts: "5" };

  assert.deepEqual(
    blockWrites(
      ["loginBlockDuration", "maxLoginAttempts"],
      { loginBlockDuration: "20", maxLoginAttempts: "5" },
      raw,
      toSeconds
    ),
    [{ key: "loginBlockDuration", value: "1200" }]
  );
  assert.deepEqual(blockWrites(["loginBlockDuration"], { loginBlockDuration: "15" }, raw, toSeconds), []);
});

test("after another block is saved, untouched fields take the new value and edits stay", () => {
  const previous = { a: "1", b: "2", c: "3" };
  const next = { a: "10", b: "2", c: "30" };
  const current = { a: "1", b: "5", c: "30" };

  assert.deepEqual(rebaseValues(previous, next, current), { a: "10", b: "5", c: "30" });
});

test("rebasing takes every value of a field that just appeared", () => {
  assert.deepEqual(rebaseValues({}, { a: "1", b: "2" }, {}), { a: "1", b: "2" });
  assert.deepEqual(rebaseValues({ a: "" }, { a: "1", b: "2" }, { a: "" }), { a: "1", b: "2" });
});

test("rebasing drops fields the part no longer has", () => {
  assert.deepEqual(rebaseValues({ a: "1", gone: "x" }, { a: "1" }, { a: "1", gone: "y" }), { a: "1" });
});

test("the line follows the changes until a save leaves an outcome", () => {
  assert.equal(blockState(undefined, 0), "idle");
  assert.equal(blockState(undefined, 2), "dirty");
  assert.equal(blockState({ kind: "saving" }, 2), "saving");
  assert.equal(blockState({ kind: "saved" }, 0), "saved");
  assert.equal(blockState({ kind: "error", reason: "x" }, 1), "error");
  assert.equal(blockState({ kind: "invalid" }, 1), "invalid");
});

test("no answer from the server is told apart from a refusal", () => {
  assert.equal(isNoAnswer(new Error("Network Error")), true);
  assert.equal(isNoAnswer(null), true);
  assert.equal(isNoAnswer({ response: { status: 400, data: { error: "no" } } }), false);
});

test("Enter in a text or number field saves the block, Escape puts it back", () => {
  const key = (k: string, extra: Partial<{ defaultPrevented: boolean; isComposing: boolean }> = {}) => ({
    key: k,
    defaultPrevented: false,
    ...extra,
  });

  assert.equal(blockKeyAction(key("Enter"), { tagName: "INPUT", type: "text" }), "save");
  assert.equal(blockKeyAction(key("Enter"), { tagName: "input", type: "number" }), "save");
  assert.equal(blockKeyAction(key("Enter"), { tagName: "INPUT" }), "save");
  assert.equal(blockKeyAction(key("Escape"), { tagName: "BUTTON" }), "discard");
  assert.equal(blockKeyAction(key("Escape"), null), "discard");
});

test("Enter keeps its own meaning on buttons, switches, text areas and while typing a character", () => {
  const enter = { key: "Enter", defaultPrevented: false };

  assert.equal(blockKeyAction(enter, { tagName: "BUTTON", type: "button" }), null);
  assert.equal(blockKeyAction(enter, { tagName: "TEXTAREA" }), null);
  assert.equal(blockKeyAction(enter, { tagName: "INPUT", type: "checkbox" }), null);
  assert.equal(blockKeyAction(enter, { tagName: "INPUT", type: "file" }), null);
  assert.equal(blockKeyAction({ ...enter, isComposing: true }, { tagName: "INPUT", type: "text" }), null);
  assert.equal(blockKeyAction({ key: "a", defaultPrevented: false }, { tagName: "INPUT", type: "text" }), null);
});

test("a key something else already handled, such as Escape closing a list, does nothing", () => {
  assert.equal(blockKeyAction({ key: "Escape", defaultPrevented: true }, { tagName: "INPUT" }), null);
  assert.equal(blockKeyAction({ key: "Enter", defaultPrevented: true }, { tagName: "INPUT" }), null);
});

test("the leaving dialog shows old and new only when both are short", () => {
  assert.deepEqual(changeSides("30 days", "60 days"), { from: "30 days", to: "60 days" });
  assert.deepEqual(changeSides(null, "On"), {});
  assert.deepEqual(changeSides("a", "x".repeat(41)), {});
  assert.deepEqual(changeSides("", "x"), { from: "", to: "x" });
});

test("a value the server stores a little differently replaces what was sent, an edit since then stays", () => {
  const previous = { smtpHost: "old.example.com", smtpUser: "files" };
  const sent = { smtpHost: " mail.example.com " };
  const next = { smtpHost: "mail.example.com", smtpUser: "files" };

  assert.deepEqual(rebaseValues(previous, next, { smtpHost: " mail.example.com ", smtpUser: "files" }, sent), next);
  assert.deepEqual(rebaseValues(previous, next, { smtpHost: "mail.example.org", smtpUser: "files" }, sent), {
    smtpHost: "mail.example.org",
    smtpUser: "files",
  });
  // The save failed, so the stored value did not change: what was typed stays.
  assert.deepEqual(rebaseValues(previous, previous, { smtpHost: " mail.example.com ", smtpUser: "files" }, sent), {
    smtpHost: " mail.example.com ",
    smtpUser: "files",
  });
});

test("Escape in a colour picker or a native list is left to the control", () => {
  assert.equal(blockKeyAction({ key: "Escape", defaultPrevented: false }, { tagName: "SELECT" }), null);
  assert.equal(blockKeyAction({ key: "Escape", defaultPrevented: false }, { tagName: "INPUT", type: "color" }), null);
  assert.equal(
    blockKeyAction({ key: "Escape", defaultPrevented: false }, { tagName: "INPUT", type: "text" }),
    "discard"
  );
});

test("a second save of the same block while one runs is refused, another block may save", async () => {
  const start = onePerBlock();
  let calls = 0;
  let finish: () => void = () => undefined;
  const slow = () =>
    new Promise<string>((resolve) => {
      calls += 1;
      finish = () => resolve("done");
    });

  const first = start("limits", slow);
  assert.ok(first);
  assert.equal(start("limits", slow), null);
  assert.ok(start("cleanUp", async () => "other"));
  finish();
  assert.equal(await first, "done");
  assert.equal(calls, 1);

  const again = start("limits", async () => "again");
  assert.equal(await again, "again");
});

test("a failed save frees the block for the next try", async () => {
  const start = onePerBlock();
  await assert.rejects(start("limits", async () => Promise.reject(new Error("boom"))) as Promise<never>);
  assert.ok(start("limits", async () => "ok"));
});

test("a failing write fails the save, a failing refresh afterwards does not", async () => {
  const errors: unknown[] = [];
  const order: string[] = [];
  await writeThenRefresh(
    async () => order.push("write"),
    [
      async () => {
        throw new Error("reload");
      },
      async () => order.push("app info"),
    ],
    (error) => errors.push(error)
  );
  assert.deepEqual(order, ["write", "app info"]);
  assert.equal(errors.length, 1);

  await assert.rejects(
    writeThenRefresh(
      async () => {
        throw new Error("refused");
      },
      [async () => order.push("never")],
      () => undefined
    ),
    /refused/
  );
  assert.ok(!order.includes("never"));
});
