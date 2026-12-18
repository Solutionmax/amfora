#!/usr/bin/env node
/**
 * Signs a release manifest. Vendor side only: the secret key never ships in the image.
 *
 * Usage: node infra/sign-release.js <version> <image> <digest> [notes]
 *   AMFORA_RELEASE_SECRET_FILE  hex Ed25519 secret, defaults to /root/secrets/amfora-release-secret.hex
 *   AMFORA_RELEASE_SECURITY_FILE  optional JSON file with the security block, see below
 *
 * Prints the manifest to stdout: base64url(payload) "." base64url(signature)
 *
 * The security block turns the update into a security update in the corner of the app
 * (apps/server/src/modules/update/security.ts reads it):
 *
 *   {
 *     "level": "required",          required: red, cannot be hidden; recommended: amber
 *     "fixed_in": "2.6.1",          the first version without the issue, at most this release
 *     "summary": "One line about the issue, at most 300 characters.",
 *     "advisories": [{ "id": "CVE-2026-12345", "severity": "critical", "summary": "One line." }]
 *   }
 *
 * severity is critical, high, medium or low; 1 to 20 advisories. A block that installations
 * would ignore is refused here, with the reasons, before anything is signed.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");

const [version, image, digest, notes = ""] = process.argv.slice(2);

if (!version || !image || !digest) {
  console.error("usage: sign-release.js <version> <image> <digest> [notes]");
  process.exit(2);
}

if (!/^sha256:[a-f0-9]{64}$/.test(digest)) {
  console.error(`not an image digest: ${digest}`);
  process.exit(2);
}

// The same rules as apps/server/src/modules/update/security.ts; sign-release.test.ts there keeps them in step.
const LEVELS = ["required", "recommended"];
const SEVERITIES = ["critical", "high", "medium", "low"];
const VERSION = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.]+)?$/;
const ADVISORY_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;
const HIDDEN = /[\p{Cc}\p{Cf}]/u;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value, max) =>
  typeof value === "string" &&
  value.trim() !== "" &&
  [...value].length <= max &&
  !HIDDEN.test(value) &&
  !LONE_SURROGATE.test(value);
const release = (v) => v.split(/[-+]/)[0].split(".").map((n) => Number.parseInt(n, 10));
const isAbove = (a, b) => {
  const [x, y] = [release(a), release(b)];
  const index = x.findIndex((part, i) => part !== y[i]);
  return index !== -1 && x[index] > y[index];
};

function securityProblems(block) {
  if (!isObject(block)) return ["security must be an object."];
  const problems = [];
  if (!LEVELS.includes(block.level)) problems.push(`level must be one of: ${LEVELS.join(", ")}.`);
  if (typeof block.fixed_in !== "string" || block.fixed_in.length > 32 || !VERSION.test(block.fixed_in)) {
    problems.push("fixed_in must be a version such as 2.6.1.");
  } else if (isAbove(block.fixed_in, version.replace(/^v/, ""))) {
    problems.push(`fixed_in (${block.fixed_in}) is higher than the release itself (${version}).`);
  }
  if (!isText(block.summary, 300)) problems.push("summary must be one line of text, at most 300 characters.");
  const { advisories } = block;
  if (!Array.isArray(advisories) || advisories.length === 0 || advisories.length > 20) {
    problems.push("advisories must be a list of 1 to 20 entries.");
    return problems;
  }
  advisories.forEach((advisory, index) => {
    if (!isObject(advisory)) return problems.push(`advisories[${index}]: must be an object.`);
    if (typeof advisory.id !== "string" || !ADVISORY_ID.test(advisory.id)) {
      problems.push(`advisories[${index}]: id must be an identifier such as CVE-2026-12345, at most 64 characters.`);
    }
    if (!SEVERITIES.includes(advisory.severity)) {
      problems.push(`advisories[${index}]: severity must be one of: ${SEVERITIES.join(", ")}.`);
    }
    if (!isText(advisory.summary, 400)) {
      problems.push(`advisories[${index}]: summary must be one line of text, at most 400 characters.`);
    }
  });
  return problems;
}

/** Only the known keys go into the payload, trimmed, so what is signed is what installations read. */
function securityBlock(file) {
  let block;
  try {
    block = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    console.error(`could not read the security block in ${file}: ${error.message}`);
    process.exit(2);
  }
  const problems = securityProblems(block);
  if (problems.length > 0) {
    console.error(`The security block in ${file} would be ignored by installations:`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(2);
  }
  return {
    level: block.level,
    fixed_in: block.fixed_in,
    summary: block.summary.trim(),
    advisories: block.advisories.map(({ id, severity, summary }) => ({ id, severity, summary: summary.trim() })),
  };
}

const securityFile = process.env.AMFORA_RELEASE_SECURITY_FILE;
const security = securityFile ? securityBlock(securityFile) : null;

const keyFile = process.env.AMFORA_RELEASE_SECRET_FILE || "/root/secrets/amfora-release-secret.hex";
const secret = Buffer.from(fs.readFileSync(keyFile, "utf8").trim(), "hex");

if (secret.length !== 64) {
  console.error(`${keyFile} should hold a 64 byte (128 hex character) secret key`);
  process.exit(2);
}

// A libsodium secret key is seed || public; Node wants the seed as a PKCS8 private key.
const privateKey = crypto.createPrivateKey({
  key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), secret.subarray(0, 32)]),
  format: "der",
  type: "pkcs8",
});

const payload = Buffer.from(
  JSON.stringify({
    purpose: "amfora-release",
    version: version.replace(/^v/, ""),
    image,
    digest,
    notes,
    released_at: new Date().toISOString().slice(0, 10),
    // Inside the signed payload, so it cannot be added, changed or taken away on the way.
    ...(security ? { security } : {}),
  })
);

const signature = crypto.sign(null, payload, privateKey);
process.stdout.write(`${payload.toString("base64url")}.${signature.toString("base64url")}\n`);
