import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createTranslator } from "next-intl";

import { settingProblem } from "./setting-problem";
import type { Config } from "./types";

const number = (key: string, min: number, max: number): Config => ({
  key,
  value: "",
  group: "security",
  type: "number",
  min,
  max,
});

test("a number outside the range of the server is a problem, also an empty field", () => {
  const length = number("passwordMinLength", 6, 64);
  for (const value of ["", "-3", "5", "65", "8.5", "abc"]) {
    assert.deepEqual(settingProblem(length, value), { key: "wholeNumber", values: { min: 6, max: 64 } }, value);
  }
  for (const value of ["6", "12", "64"]) assert.equal(settingProblem(length, value), null, value);
});

test("a field in minutes is judged in seconds and named in minutes", () => {
  const pause = number("loginBlockDuration", 60, 2592000);
  assert.deepEqual(settingProblem(pause, ""), { key: "minutes", values: { min: 1, max: 43200 } });
  assert.equal(settingProblem(pause, "0.5")?.key, "minutes");
  assert.equal(settingProblem(pause, "1.5"), null);
});

test("a webhook address starts with http or is empty", () => {
  const hook: Config = { key: "webhookUrl", value: "", group: "security", type: "text" };
  assert.equal(settingProblem(hook, ""), null);
  assert.equal(settingProblem(hook, "https://example.test/hook"), null);
  assert.equal(settingProblem(hook, "example.test")?.key, "webAddress");
});

test("a setting without a range is left to the server", () => {
  assert.equal(settingProblem({ key: "appName", value: "", group: "general", type: "text" }, ""), null);
});

test("every problem has a text with its numbers in every language", () => {
  for (const file of readdirSync("messages").filter((name) => name.endsWith(".json"))) {
    const messages = JSON.parse(readFileSync(`messages/${file}`, "utf8"));
    const t = createTranslator({ locale: file.replace(".json", ""), messages }) as (
      key: string,
      values?: Record<string, number>
    ) => string;
    for (const key of ["wholeNumber", "minutes"]) {
      const text = t(`settings.errors.${key}`, { min: 6, max: 64 });
      assert.ok(text.includes("6") && text.includes("64"), `${file}: ${text}`);
    }
    assert.ok(t("settings.errors.webAddress").includes("https://"), file);
  }
});
