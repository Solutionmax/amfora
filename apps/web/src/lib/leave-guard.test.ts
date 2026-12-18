import assert from "node:assert/strict";
import { test } from "node:test";

import { leaveHref, leaveTo, setLeaveInterceptor } from "./leave-guard";

const here = {
  href: "https://files.example.com/settings/storage",
  origin: "https://files.example.com",
  pathname: "/settings/storage",
  search: "",
};
const click = { button: 0, defaultPrevented: false, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
const link = (href: string, extra: Partial<{ target: string; download: boolean }> = {}) => ({
  href,
  target: "",
  download: false,
  ...extra,
});

test("a link to another page of the app is held back with where it goes", () => {
  assert.equal(leaveHref(click, link("https://files.example.com/settings/email"), here), "/settings/email");
  assert.equal(leaveHref(click, link("/files?folder=2#top"), here), "/files?folder=2#top");
  assert.equal(leaveHref(click, link("/settings/storage?x=1"), here), "/settings/storage?x=1");
});

test("opening in another tab, a download or a modified click leaves the page alone", () => {
  assert.equal(leaveHref(click, link("/files", { target: "_blank" }), here), null);
  assert.equal(leaveHref(click, link("/files", { download: true }), here), null);
  assert.equal(leaveHref({ ...click, metaKey: true }, link("/files"), here), null);
  assert.equal(leaveHref({ ...click, ctrlKey: true }, link("/files"), here), null);
  assert.equal(leaveHref({ ...click, shiftKey: true }, link("/files"), here), null);
  assert.equal(leaveHref({ ...click, button: 1 }, link("/files"), here), null);
  assert.equal(leaveHref(click, link("/files", { target: "_self" }), here), "/files");
});

test("another site, the same page, a handled click or no link is not held back", () => {
  assert.equal(leaveHref(click, link("https://example.org/"), here), null);
  assert.equal(leaveHref(click, link("/settings/storage"), here), null);
  assert.equal(leaveHref(click, link("#limits"), here), null);
  assert.equal(leaveHref({ ...click, defaultPrevented: true }, link("/files"), here), null);
  assert.equal(leaveHref(click, null, here), null);
});

test("moving by code asks the page with changes first, and goes at once without one", () => {
  const went: string[] = [];
  leaveTo("/settings/email", () => went.push("direct"));
  assert.deepEqual(went, ["direct"]);

  const asked: string[] = [];
  setLeaveInterceptor((href) => {
    asked.push(href);
    return true;
  });
  leaveTo("/settings/email", () => went.push("held"));
  assert.deepEqual(asked, ["/settings/email"]);
  assert.deepEqual(went, ["direct"]);

  const releaseFirst = setLeaveInterceptor(() => false);
  leaveTo("/settings/email", () => went.push("allowed"));
  assert.deepEqual(went, ["direct", "allowed"]);

  // A page that went away late does not take the question of the page that came after it.
  const releaseNext = setLeaveInterceptor(() => true);
  releaseFirst();
  leaveTo("/settings/email", () => went.push("still held"));
  assert.deepEqual(went, ["direct", "allowed"]);
  releaseNext();
  leaveTo("/settings/email", () => went.push("free"));
  assert.deepEqual(went, ["direct", "allowed", "free"]);
});
