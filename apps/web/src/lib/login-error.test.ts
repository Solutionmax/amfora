import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { createTranslator } from "next-intl";

import { loginErrorKey, signInNotice } from "./login-error";

const messagesDir = path.resolve(__dirname, "../../messages");
const lookup = (messages: Record<string, unknown>, key: string) =>
  key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages);

test("a wrong password maps to the translated invalid credentials text", () => {
  assert.equal(loginErrorKey("Invalid credentials"), "errors.invalidCredentials");
});

test("everything the server says at sign in has a text in every language", () => {
  const files = readdirSync(messagesDir).filter((name) => name.endsWith(".json"));
  assert.equal(files.length, 8);
  const refusals = [
    "Invalid credentials",
    "Account is inactive. Please contact an administrator.",
    "Too many failed attempts. Please try again later.",
    "This code was used before. Wait for the next one.",
    "Login challenge is invalid or expired",
    "Invalid verification code",
    "Invalid password",
  ];
  for (const name of files) {
    const messages = JSON.parse(readFileSync(path.join(messagesDir, name), "utf8"));
    for (const words of refusals) {
      const text = lookup(messages, loginErrorKey(words));
      assert.equal(typeof text, "string", `${name}: ${words}`);
      assert.ok((text as string).length > 0, name);
    }
  }
});

test("other server words keep their own key", () => {
  assert.equal(loginErrorKey("Invalid password"), "errors.Invalid password");
});

test("the sign in page shows only texts of its own, whatever the address says", () => {
  const codes = [
    "oauth_error",
    "registration_disabled",
    "provider_disabled",
    "state_expired",
    "account_inactive",
    "email_in_use",
    "no_email",
  ];
  for (const name of readdirSync(messagesDir).filter((file) => file.endsWith(".json"))) {
    const messages = JSON.parse(readFileSync(path.join(messagesDir, name), "utf8"));
    const t = createTranslator({ locale: name.replace(".json", ""), messages }) as never;
    const failed = signInNotice(t, "auth_failed");
    assert.equal(failed, messages.auth.errors.auth_failed);
    for (const code of codes) assert.notEqual(signInNotice(t, code), failed, `${name}: ${code}`);
    for (const code of ["missing_code", "x", "Call 555", "100%", "a.b", "", "constructor"]) {
      assert.equal(signInNotice(t, code), failed, `${name}: ${code}`);
    }
  }
});
