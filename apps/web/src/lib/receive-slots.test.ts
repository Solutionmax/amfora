import assert from "node:assert/strict";
import { test } from "node:test";

import { exceedsMaxFiles, type QueuedUpload } from "./receive-slots";

const makeFile = (name: string) => new File(["x"], name);
const queueOf = (files: File[], status = "pending"): QueuedUpload[] => files.map((file) => ({ file, status }));

test("a link with Max files 1 accepts its one file", () => {
  const file = makeFile("a.txt");
  assert.equal(exceedsMaxFiles({ file, queue: queueOf([file]), alreadyReceived: 0, maxFiles: 1 }), false);
});

test("a link with Max files 3 accepts exactly three files from one batch", () => {
  const files = ["a", "b", "c", "d"].map(makeFile);
  const queue = queueOf(files);
  const refused = files.map((file) => exceedsMaxFiles({ file, queue, alreadyReceived: 0, maxFiles: 3 }));
  assert.deepEqual(refused, [false, false, false, true]);
});

test("files the link already holds take their slots", () => {
  const files = ["a", "b"].map(makeFile);
  const queue = queueOf(files);
  assert.equal(exceedsMaxFiles({ file: files[0], queue, alreadyReceived: 1, maxFiles: 2 }), false);
  assert.equal(exceedsMaxFiles({ file: files[1], queue, alreadyReceived: 1, maxFiles: 2 }), true);
});

test("a refused file earlier in the queue does not take a slot", () => {
  const rejected = makeFile("big.bin");
  const file = makeFile("a.txt");
  const queue = [
    { file: rejected, status: "error" },
    { file, status: "pending" },
  ];
  assert.equal(exceedsMaxFiles({ file, queue, alreadyReceived: 0, maxFiles: 1 }), false);
});

test("a file sent earlier from this page still counts", () => {
  const sent = makeFile("sent.txt");
  const file = makeFile("a.txt");
  const queue = [
    { file: sent, status: "success" },
    { file, status: "pending" },
  ];
  assert.equal(exceedsMaxFiles({ file, queue, alreadyReceived: 0, maxFiles: 1 }), true);
});

test("a file not in the queue yet counts after everything queued", () => {
  const queue = queueOf([makeFile("a.txt")]);
  assert.equal(exceedsMaxFiles({ file: makeFile("b.txt"), queue, alreadyReceived: 0, maxFiles: 2 }), false);
  assert.equal(exceedsMaxFiles({ file: makeFile("b.txt"), queue, alreadyReceived: 1, maxFiles: 2 }), true);
});
