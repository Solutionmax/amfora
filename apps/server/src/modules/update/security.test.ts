import assert from "node:assert/strict";
import { test } from "node:test";

import { highestSeverity, parseSecurity, securityProblems } from "./security";

const block = {
  level: "required",
  fixed_in: "2.6.1",
  summary: "  A share that had ended could still list its file names.  ",
  advisories: [
    { id: "CVE-2026-12345", severity: "medium", summary: "File names of an ended share." },
    { id: "GHSA-abcd-1234-efgh", severity: "critical", summary: "Remote code execution in image optimization." },
  ],
};

test("a valid block is read in its known shape, trimmed", () => {
  assert.deepEqual(parseSecurity(block, "2.6.1"), {
    level: "required",
    fixed_in: "2.6.1",
    summary: "A share that had ended could still list its file names.",
    advisories: [
      { id: "CVE-2026-12345", severity: "medium", summary: "File names of an ended share." },
      { id: "GHSA-abcd-1234-efgh", severity: "critical", summary: "Remote code execution in image optimization." },
    ],
  });
  assert.equal(parseSecurity({ ...block, level: "recommended" }, "2.7.0")?.level, "recommended");
});

test("keys this version does not know are dropped, not refused", () => {
  const later = {
    ...block,
    cvss: 9.8,
    advisories: [{ ...block.advisories[0], package: "next", url: "https://example.test/advisory" }],
  };
  assert.deepEqual(parseSecurity(later, "2.6.1")?.advisories, [
    { id: "CVE-2026-12345", severity: "medium", summary: "File names of an ended share." },
  ]);
  assert.equal("cvss" in (parseSecurity(later, "2.6.1") ?? {}), false);
});

test("no block at all is no security release", () => {
  assert.equal(parseSecurity(undefined, "2.6.1"), null);
  assert.equal(parseSecurity(null, "2.6.1"), null);
});

test("an unknown level drops the whole block", () => {
  for (const level of ["critical", "REQUIRED", "urgent", "", 1, null]) {
    assert.equal(parseSecurity({ ...block, level }, "2.6.1"), null, `level ${String(level)}`);
  }
});

test("a broken block is dropped as a whole, never thrown", () => {
  const broken: unknown[] = [
    "required",
    42,
    [block],
    {},
    { ...block, fixed_in: "latest" },
    { ...block, fixed_in: "v2.6.1" },
    { ...block, fixed_in: 261 },
    { ...block, fixed_in: `2.6.1-${"x".repeat(40)}` },
    { ...block, summary: "" },
    { ...block, summary: "   " },
    { ...block, summary: "x".repeat(301) },
    { ...block, summary: "Line one\nline two" },
    { ...block, summary: "Looks fine‮enif skool" },
    { ...block, summary: "zero​width" },
    { ...block, summary: "lone \uD800 surrogate" },
    { ...block, advisories: [] },
    { ...block, advisories: "CVE-2026-12345" },
    { ...block, advisories: Array.from({ length: 21 }, () => block.advisories[0]) },
    { ...block, advisories: [{ ...block.advisories[0], severity: "severe" }] },
    { ...block, advisories: [{ ...block.advisories[0], id: "../etc/passwd" }] },
    { ...block, advisories: [{ ...block.advisories[0], id: "x".repeat(65) }] },
    { ...block, advisories: [{ ...block.advisories[0], summary: undefined }] },
    { ...block, advisories: [null] },
    { ...block, advisories: [["CVE-2026-12345", "high", "text"]] },
  ];

  for (const candidate of broken) {
    assert.doesNotThrow(() => parseSecurity(candidate, "2.6.1"));
    assert.equal(parseSecurity(candidate, "2.6.1"), null, JSON.stringify(candidate));
    assert.ok(securityProblems(candidate, "2.6.1").length > 0, JSON.stringify(candidate));
  }
});

test("a fix cannot lie beyond the release that offers it; a beta of it counts as that release", () => {
  assert.equal(parseSecurity({ ...block, fixed_in: "2.6.2" }, "2.6.1"), null);
  assert.equal(parseSecurity({ ...block, fixed_in: "3.0.0" }, "2.6.1"), null);
  assert.ok(parseSecurity({ ...block, fixed_in: "2.6.0" }, "2.6.1"), "an earlier fix carried forward");
  assert.ok(parseSecurity({ ...block, fixed_in: "2.6.1-beta.2" }, "2.6.1"));
  assert.ok(parseSecurity({ ...block, fixed_in: "2.6.1" }, "2.6.1-beta.1"));
  assert.deepEqual(securityProblems({ ...block, fixed_in: "2.7.0" }, "2.6.1"), [
    "fixed_in (2.7.0) is higher than the release itself (2.6.1).",
  ]);
});

test("the problems name what is wrong, for whoever signs the block", () => {
  assert.deepEqual(securityProblems(block, "2.6.1"), []);
  assert.deepEqual(securityProblems({ ...block, level: "urgent", advisories: [{ id: "x", severity: "bad" }] }), [
    "level must be one of: required, recommended.",
    "advisories[0]: severity must be one of: critical, high, medium, low.",
    "advisories[0]: summary must be one line of text, at most 400 characters.",
  ]);
});

test("the worst severity names the release", () => {
  assert.equal(highestSeverity(parseSecurity(block, "2.6.1")!), "critical");
  assert.equal(highestSeverity({ advisories: [{ id: "a", severity: "low", summary: "x" }] }), "low");
  assert.equal(
    highestSeverity({
      advisories: [
        { id: "a", severity: "medium", summary: "x" },
        { id: "b", severity: "high", summary: "x" },
      ],
    }),
    "high"
  );
});
