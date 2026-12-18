import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

import { verifyManifest } from "./manifest";
import { securityProblems } from "./security";

// The vendor side script that signs the manifest, run as it runs at a release. It must sign
// exactly the security blocks installations accept, and refuse the ones they would ignore.
const SCRIPT = path.resolve(__dirname, "../../../../../infra/sign-release.js");
const DIGEST = `sha256:${"d".repeat(64)}`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "amfora-sign-"));
const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const seed = privateKey.export({ format: "der", type: "pkcs8" }).subarray(16);
const publicRaw = publicKey.export({ format: "der", type: "spki" }).subarray(12);
const keyFile = path.join(dir, "secret.hex");
fs.writeFileSync(keyFile, Buffer.concat([seed, publicRaw]).toString("hex"));

after(() => fs.rmSync(dir, { recursive: true, force: true }));

function sign(version: string, block?: unknown) {
  const env: NodeJS.ProcessEnv = { ...process.env, AMFORA_RELEASE_SECRET_FILE: keyFile };
  delete env.AMFORA_RELEASE_SECURITY_FILE;
  if (block !== undefined) {
    const file = path.join(dir, `security-${crypto.randomUUID()}.json`);
    fs.writeFileSync(file, typeof block === "string" ? block : JSON.stringify(block));
    env.AMFORA_RELEASE_SECURITY_FILE = file;
  }
  const run = spawnSync(process.execPath, [SCRIPT, version, "ghcr.io/solutionmax/amfora", DIGEST, "Notes."], {
    env,
    encoding: "utf8",
  });
  return { status: run.status, manifest: verifyManifest(run.stdout, publicRaw.toString("hex")), stderr: run.stderr };
}

const block = {
  level: "required",
  fixed_in: "2.6.1",
  summary: " Closes a remote code execution in image optimization. ",
  advisories: [{ id: "CVE-2026-12345", severity: "critical", summary: "Image optimization.", package: "next" }],
};

test("without a block the manifest is an ordinary release, as before", () => {
  const { status, manifest } = sign("2.6.0");
  assert.equal(status, 0);
  assert.equal(manifest?.version, "2.6.0");
  assert.equal(manifest?.security, null);
});

test("a security block is signed into the manifest in the shape installations read", () => {
  const { status, manifest } = sign("2.6.1", block);
  assert.equal(status, 0);
  assert.deepEqual(manifest?.security, {
    level: "required",
    fixed_in: "2.6.1",
    summary: "Closes a remote code execution in image optimization.",
    advisories: [{ id: "CVE-2026-12345", severity: "critical", summary: "Image optimization." }],
  });
});

test("the script refuses exactly the blocks installations would ignore", () => {
  const candidates: unknown[] = [
    { ...block, level: "urgent" },
    { ...block, fixed_in: "2.7.0" },
    { ...block, fixed_in: "2.6.1-beta.1" },
    { ...block, fixed_in: "next" },
    { ...block, summary: "two\nlines" },
    { ...block, summary: "x".repeat(301) },
    { ...block, advisories: [] },
    { ...block, advisories: [{ ...block.advisories[0], severity: "severe" }] },
    { ...block, advisories: [{ ...block.advisories[0], id: "has space" }] },
    { ...block, advisories: [{ ...block.advisories[0], summary: "‮reversed" }] },
    [block],
    "not json at all {",
  ];

  for (const candidate of candidates) {
    const parsed = typeof candidate === "string" ? null : candidate;
    const accepted = parsed !== null && securityProblems(parsed, "2.6.1").length === 0;
    const { status, manifest, stderr } = sign("2.6.1", candidate);

    assert.equal(status === 0, accepted, `${JSON.stringify(candidate)}: ${stderr}`);
    if (accepted) assert.ok(manifest?.security, JSON.stringify(candidate));
    else assert.equal(manifest, null, "nothing is printed for a refused block");
  }
});
