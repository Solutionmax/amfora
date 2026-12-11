import assert from "node:assert/strict";
import { test } from "node:test";

import { embedKindOf } from "./embed-kind";

test("pictures, video and sound are told apart by extension", () => {
  assert.equal(embedKindOf("png"), "image");
  assert.equal(embedKindOf("svg"), "image");
  assert.equal(embedKindOf("mp4"), "video");
  assert.equal(embedKindOf("mov"), "video");
  assert.equal(embedKindOf("mp3"), "audio");
  assert.equal(embedKindOf("flac"), "audio");
});

test("the extension is read without regard to case", () => {
  assert.equal(embedKindOf("JPG"), "image");
  assert.equal(embedKindOf("WebM"), "video");
});

test("an ogg file is sound, as the content type it is served with says", () => {
  assert.equal(embedKindOf("ogg"), "audio");
});

test("anything that is not media has no kind and is not embedded", () => {
  for (const extension of ["pdf", "zip", "html", "txt", "exe", ""]) {
    assert.equal(embedKindOf(extension), null, extension);
  }
});
