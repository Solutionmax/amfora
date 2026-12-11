import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { loginErrorKey } from "./login-error";

const messagesDir = path.resolve(__dirname, "../../messages");
const lookup = (messages: Record<string, unknown>, key: string) =>
  key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages);

test("a wrong password maps to the translated invalid credentials text", () => {
  assert.equal(loginErrorKey("Invalid credentials"), "errors.invalidCredentials");
});

test("the invalid credentials text exists in every language", () => {
  const files = readdirSync(messagesDir).filter((name) => name.endsWith(".json"));
  assert.equal(files.length, 8);
  for (const name of files) {
    const messages = JSON.parse(readFileSync(path.join(messagesDir, name), "utf8"));
    const text = lookup(messages, loginErrorKey("Invalid credentials"));
    assert.equal(typeof text, "string", name);
    assert.ok((text as string).length > 0, name);
  }
});

test("other server words keep their own key", () => {
  assert.equal(loginErrorKey("Invalid password"), "errors.Invalid password");
});
