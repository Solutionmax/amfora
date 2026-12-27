import assert from "node:assert/strict";
import { test } from "node:test";

import { isOwnedMultipartObject } from "./multipart-access";
import { isOwnObjectName, newUploadName } from "./object-name";

test("a new upload name belongs to its user, is short, and is never given twice", () => {
  const name = newUploadName("alice");
  assert.ok(isOwnObjectName("alice", name) && isOwnedMultipartObject("alice", name), name);
  assert.equal(name.split("/").length, 2);
  assert.ok(Buffer.byteLength(name.split("/")[1]) < 100);
  assert.notEqual(newUploadName("alice"), name);
});

test("names of older versions, with the file name in them, are still accepted for their user only", () => {
  const old = "alice/1766600000000-x7k2p-r\u00e9sum\u00e9 (final).pdf";
  assert.equal(isOwnObjectName("alice", old), true);
  assert.equal(isOwnObjectName("bob", old), false);
  for (const name of ["alice/", "alice/../bob/x", "alice//x", "alice/."]) {
    assert.equal(isOwnObjectName("alice", name), false, name);
  }
});
