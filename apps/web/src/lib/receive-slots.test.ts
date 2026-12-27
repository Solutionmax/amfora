import assert from "node:assert/strict";
import { test } from "node:test";

import { fileExtension, fileStem, refusedFiles, type QueuedUpload, type ReceiveLimits } from "./receive-slots";

const makeFile = (name: string, size = 1) => new File(["x".repeat(size)], name);
const queueOf = (files: File[], status = "pending"): QueuedUpload[] => files.map((file) => ({ file, status }));
const open: ReceiveLimits = { maxFiles: null, maxFileSize: null, allowedFileTypes: null, currentFileCount: 0 };
/** The refusals by file name, in the order of the queue. */
const refused = (queue: QueuedUpload[], limits: Partial<ReceiveLimits>) =>
  Object.fromEntries([...refusedFiles(queue, { ...open, ...limits })].map(([file, why]) => [file.name, why]));

test("a link without limits refuses only an empty file, which storage does not take", () => {
  const queue = queueOf([makeFile("a.txt"), makeFile("README"), makeFile("empty.txt", 0)]);
  assert.deepEqual(refused(queue, {}), { "empty.txt": "empty" });
});

test("a link with Max files 1 accepts its one file", () => {
  assert.deepEqual(refused(queueOf([makeFile("a.txt")]), { maxFiles: 1 }), {});
});

test("a link with Max files 3 accepts exactly three files from one batch", () => {
  assert.deepEqual(refused(queueOf(["a", "b", "c", "d"].map((name) => makeFile(name))), { maxFiles: 3 }), {
    d: "count",
  });
});

test("files the link already holds take their slots", () => {
  const queue = queueOf([makeFile("a"), makeFile("b")]);
  assert.deepEqual(refused(queue, { maxFiles: 2, currentFileCount: 1 }), { b: "count" });
});

test("a file refused for its type or size leaves its slot to a good one", () => {
  const queue = queueOf([makeFile("run.exe"), makeFile("big.txt", 20), makeFile("a.txt"), makeFile("b.png")]);
  assert.deepEqual(refused(queue, { maxFiles: 2, maxFileSize: 10, allowedFileTypes: "txt,png" }), {
    "run.exe": "type",
    "big.txt": "size",
  });
});

test("a file that failed on the way leaves its slot as well", () => {
  const queue = [...queueOf([makeFile("lost.txt")], "error"), ...queueOf([makeFile("a.txt")])];
  assert.deepEqual(refused(queue, { maxFiles: 1 }), {});
});

test("files sent or on their way from this page keep their slot, wherever they are in the list", () => {
  const queue = [
    ...queueOf([makeFile("retry.txt")]),
    ...queueOf([makeFile("sent.txt")], "success"),
    ...queueOf([makeFile("going.txt")], "uploading"),
  ];
  assert.deepEqual(refused(queue, { maxFiles: 2 }), { "retry.txt": "count" });
});

test("types are compared the way the server does it", () => {
  const queue = queueOf([makeFile("A.PDF"), makeFile("b.docx"), makeFile("README")]);
  assert.deepEqual(refused(queue, { allowedFileTypes: ".pdf, DocX" }), { README: "type" });
});

test("a name without a dot has no extension, and only the last one is taken off", () => {
  assert.equal(fileExtension("README"), "");
  assert.equal(fileExtension("archive.tar.gz"), "gz");
  assert.equal(fileStem("my.binary.bin"), "my.binary");
  assert.equal(fileStem("README"), "README");
});
