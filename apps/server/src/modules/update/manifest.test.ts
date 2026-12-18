import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test } from "node:test";

import { verifyManifest, verifySigned } from "./manifest";

const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const publicKeyHex = publicKey.export({ format: "der", type: "spki" }).subarray(12).toString("hex");
const otherKey = crypto.generateKeyPairSync("ed25519").privateKey;

const release = {
  purpose: "amfora-release",
  version: "1.2.0",
  image: "ghcr.io/solutionmax/amfora",
  digest: `sha256:${"a".repeat(64)}`,
  notes: "Download counter",
  released_at: "2026-09-21",
};

function sign(payload: unknown, key = privateKey): string {
  const body = Buffer.from(JSON.stringify(payload));
  return `${body.toString("base64url")}.${crypto.sign(null, body, key).toString("base64url")}`;
}

test("a manifest signed with our key is accepted", () => {
  assert.deepEqual(verifyManifest(sign(release), publicKeyHex), { ...release, security: null });
  assert.deepEqual(verifyManifest(` ${sign(release)}\n`, publicKeyHex), { ...release, security: null });
});

test("nothing unsigned, wrongly signed or tampered with gets through", () => {
  assert.equal(verifyManifest(sign(release, otherKey), publicKeyHex), null, "signed with another key");

  const [payload, signature] = sign(release).split(".");
  const swapped = Buffer.from(JSON.stringify({ ...release, digest: `sha256:${"b".repeat(64)}` })).toString("base64url");
  assert.equal(verifyManifest(`${swapped}.${signature}`, publicKeyHex), null, "payload swapped");
  assert.equal(verifyManifest(payload, publicKeyHex), null, "signature missing");
  assert.equal(verifyManifest(`${payload}.`, publicKeyHex), null, "signature empty");
  assert.equal(verifyManifest("not a manifest", publicKeyHex), null);
  assert.equal(verifyManifest(sign(release), "deadbeef"), null, "public key the wrong length");
});

test("a manifest for another product cannot be replayed as an Amfora release", () => {
  assert.equal(verifyManifest(sign({ ...release, purpose: "pharos-release" }), publicKeyHex), null);
});

test("a manifest missing a usable version, image or digest is refused", () => {
  assert.equal(verifyManifest(sign({ ...release, version: "latest" }), publicKeyHex), null);
  assert.equal(verifyManifest(sign({ ...release, digest: "sha256:short" }), publicKeyHex), null);
  assert.equal(verifyManifest(sign({ ...release, image: "ghcr.io/x;rm -rf /" }), publicKeyHex), null);
});

const security = {
  level: "required",
  fixed_in: "1.2.0",
  summary: "A share that had ended could still list its file names.",
  advisories: [{ id: "CVE-2026-12345", severity: "high", summary: "File names of an ended share." }],
};

test("the security block is read from inside the signed payload", () => {
  const manifest = verifyManifest(sign({ ...release, security }), publicKeyHex);
  assert.deepEqual(manifest?.security, security);
  assert.equal(manifest?.version, "1.2.0");
});

test("the security block cannot be added or changed without the key", () => {
  const [, signature] = sign(release).split(".");
  const forged = Buffer.from(JSON.stringify({ ...release, security })).toString("base64url");
  assert.equal(verifyManifest(`${forged}.${signature}`, publicKeyHex), null, "block added after signing");

  const [, signed] = sign({ ...release, security: { ...security, level: "recommended" } }).split(".");
  const raised = Buffer.from(JSON.stringify({ ...release, security })).toString("base64url");
  assert.equal(verifyManifest(`${raised}.${signed}`, publicKeyHex), null, "level raised after signing");
});

test("a broken or unknown block leaves an ordinary update, never a refused manifest", () => {
  for (const block of [
    { ...security, level: "panic" },
    { ...security, fixed_in: "9.9.9" },
    { ...security, advisories: [] },
    "required",
    [security],
    42,
  ]) {
    const manifest = verifyManifest(sign({ ...release, security: block }), publicKeyHex);
    assert.ok(manifest, JSON.stringify(block));
    assert.equal(manifest.security, null, JSON.stringify(block));
    assert.equal(manifest.digest, release.digest);
  }
});

/**
 * verifyManifest exactly as 2.5.1 and earlier ship it. Those installations read every manifest
 * published from now on, so a manifest with the security block must pass this unchanged.
 */
function verifyManifestAsIn251(token: string, key: string) {
  const parsed = verifySigned(token, key, "amfora-release");
  if (!parsed) return null;
  const manifest = parsed as Record<string, any>;
  if (typeof manifest.version !== "string" || !/^\d+\.\d+\.\d+/.test(manifest.version)) return null;
  if (typeof manifest.image !== "string" || !/^[a-z0-9.\-_/]+$/.test(manifest.image)) return null;
  if (typeof manifest.digest !== "string" || !/^sha256:[a-f0-9]{64}$/.test(manifest.digest)) return null;
  return {
    purpose: manifest.purpose,
    version: manifest.version,
    image: manifest.image,
    digest: manifest.digest,
    notes: typeof manifest.notes === "string" ? manifest.notes : "",
    released_at: typeof manifest.released_at === "string" ? manifest.released_at : "",
  };
}

test("installations on 2.5.1 and earlier accept a manifest with the block and update as before", () => {
  assert.deepEqual(verifyManifestAsIn251(sign({ ...release, security }), publicKeyHex), release);
  assert.deepEqual(verifyManifestAsIn251(sign({ ...release, security: { level: "panic" } }), publicKeyHex), release);
});
