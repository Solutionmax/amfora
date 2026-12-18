import assert from "node:assert/strict";
import { test } from "node:test";

import {
  changedConfigs,
  changedFields,
  draftProblems,
  isDraftDirty,
  radiusFeel,
  rebaseDraft,
  remToPx,
  tidyDraft,
  type BrandDraft,
} from "./draft";

const stored: BrandDraft = {
  name: "Amfora",
  description: "Secure",
  color: "#0079d2",
  radiusPx: 8,
  font: "",
  theme: "stage",
  showCredit: true,
  css: "",
  mailFooter: "",
};

test("nothing changed means clean and no writes", () => {
  assert.equal(isDraftDirty(stored, { ...stored }), false);
  assert.deepEqual(changedConfigs(stored, { ...stored }), []);
});

test("changed fields become config writes with stored formats", () => {
  const draft = { ...stored, color: "#E5641B", radiusPx: 12, showCredit: false, name: " Hoasted " };

  assert.equal(isDraftDirty(stored, draft), true);
  assert.deepEqual(changedConfigs(stored, draft), [
    { key: "appName", value: "Hoasted" },
    { key: "appPrimaryColor", value: "#e5641b" },
    { key: "appRadius", value: "0.75rem" },
    { key: "appHideCredit", value: "true" },
  ]);
});

test("skipped fields are not written", () => {
  const draft = { ...stored, css: "a{}", showCredit: false };

  assert.deepEqual(changedConfigs(stored, draft, ["css", "showCredit"]), []);
});

test("rebase keeps edits and takes fresh stored values elsewhere", () => {
  const next = { ...stored, description: "New from server" };
  const draft = { ...stored, name: "Edited" };

  assert.deepEqual(rebaseDraft(stored, next, draft), { ...next, name: "Edited" });
});

test("a saved field takes what the server keeps of it, so the save leaves no change behind", () => {
  const sent = { css: "@import url(x.css); a { color: red }" };
  const cleaned = { ...stored, css: "a { color: red }" };
  const draft = { ...stored, ...sent };

  assert.deepEqual(rebaseDraft(stored, cleaned, draft, sent), cleaned);
  // Typed again since: that stays. Nothing stored (a failed save): what was sent stays too.
  assert.deepEqual(rebaseDraft(stored, cleaned, { ...draft, css: "b {}" }, sent).css, "b {}");
  assert.deepEqual(rebaseDraft(stored, stored, draft, sent).css, sent.css);
});

test("radius helpers", () => {
  assert.equal(remToPx("0.5rem"), 8);
  assert.equal(remToPx("nonsense"), 8);
  assert.equal(radiusFeel(2), "sharp");
  assert.equal(radiusFeel(8), "soft");
  assert.equal(radiusFeel(14), "round");
});

test("the mail footer line is written on one line, trimmed", () => {
  const draft = { ...stored, mailFooter: "  Northfield Studio,\n  Keizersgracht 12 " };

  assert.deepEqual(changedConfigs(stored, draft), [
    { key: "appMailFooter", value: "Northfield Studio, Keizersgracht 12" },
  ]);
});

test("the changed fields are counted for the line under the preview", () => {
  assert.deepEqual(changedFields(stored, { ...stored }), []);
  assert.deepEqual(changedFields(stored, { ...stored, theme: "paper", name: "Clarke" }), ["name", "theme"]);
});

test("an empty name or a colour that is not a hex code holds the save back", () => {
  assert.deepEqual(draftProblems(stored), {});
  assert.deepEqual(draftProblems({ ...stored, name: "  " }), { name: "nameRequired" });
  assert.deepEqual(draftProblems({ ...stored, color: "#12" }), { color: "colorInvalid" });
  assert.deepEqual(draftProblems({ ...stored, color: "" }), {});
});

test("a tidied draft is what the server stores, so nothing differs after a save", () => {
  const draft = { ...stored, name: " Clarke ", color: "#E5641B", mailFooter: "  Clarke   Studio ", radiusPx: 12 };
  const tidy = tidyDraft(draft);

  assert.deepEqual(tidy, { ...draft, name: "Clarke", color: "#e5641b", mailFooter: "Clarke Studio" });
  assert.deepEqual(changedFields(tidyDraft({ ...stored, name: " Amfora " }), stored), []);
});
