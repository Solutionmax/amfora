import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createTranslator } from "next-intl";

const MESSAGES_DIR = join(process.cwd(), "messages");
/** Every text about the length of a new password. */
const KEYS = [
  "validation.passwordLength",
  "register.validation.passwordMinLength",
  "registerWithInvite.validation.passwordMinLength",
  "auth.calm.passwordRule",
  "users.calm.form.passwordHint",
  "profile.calm.passwordHint",
];

test("the texts about the length of a password name the length that is set, in every language", () => {
  const files = readdirSync(MESSAGES_DIR).filter((name) => name.endsWith(".json"));
  assert.equal(files.length, 8);
  for (const file of files) {
    const messages = JSON.parse(readFileSync(join(MESSAGES_DIR, file), "utf8"));
    const t = createTranslator({ locale: file.replace(".json", ""), messages }) as unknown as (
      key: string,
      values: { min: number }
    ) => string;
    for (const key of KEYS) {
      for (const min of [6, 12, 23]) assert.match(t(key, { min }), new RegExp(`\\b${min}\\b`), `${file} ${key}`);
    }
  }
});
