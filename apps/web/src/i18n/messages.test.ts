import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const FOLDER = new URL("../../messages/", import.meta.url);
const ENGLISH = "en-US.json";

/** Names and examples that are the same everywhere. */
const SAME_EVERYWHERE = new Set([
  "Powered by Amfora",
  "OIDC (OpenID Connect)",
  "OpenID Connect",
  "OpenID Connect (SSO)",
  "OAuth 2.0",
  "pdf jpg png",
  "XXXX-XXXX",
  // The credit the makers of the location data ask for.
  "IP geolocation by DB-IP",
]);

type Messages = { [key: string]: string | Messages };

const flat = (messages: Messages, path = ""): [string, string][] =>
  Object.entries(messages).flatMap(([key, value]): [string, string][] =>
    typeof value === "string" ? [[path + key, value]] : flat(value, `${path}${key}.`)
  );

const read = (file: string) => new Map(flat(JSON.parse(readFileSync(new URL(file, FOLDER), "utf8"))));
const english = read(ENGLISH);
const others = readdirSync(FOLDER)
  .filter((file) => file.endsWith(".json") && file !== ENGLISH)
  .map((file) => ({ file, texts: read(file) }));

/** The words of a text, without the values it fills in and without addresses. */
const words = (text: string) =>
  text
    .replace(/\{[^}]*\}/g, " ")
    .split(/\s+/)
    .filter((word) => /[a-z]{2}/i.test(word) && !word.includes("/"));

test("every language has the same texts as English", () => {
  for (const { file, texts } of others) {
    assert.deepEqual(
      [...english.keys()].filter((key) => !texts.has(key)),
      [],
      `missing in ${file}`
    );
    assert.deepEqual(
      [...texts.keys()].filter((key) => !english.has(key)),
      [],
      `only in ${file}`
    );
  }
});

test("no text is left in English in all other languages", () => {
  const untranslated = [...english].filter(
    ([key, text]) =>
      words(text).length >= 2 && !SAME_EVERYWHERE.has(text) && others.every(({ texts }) => texts.get(key) === text)
  );
  assert.deepEqual(
    untranslated.map(([key]) => key),
    []
  );
});

test("no whole sentence is left in English in any language", () => {
  const SENTENCE_WORDS = 5;
  for (const { file, texts } of others) {
    const untranslated = [...english].filter(
      ([key, text]) => words(text).length >= SENTENCE_WORDS && !SAME_EVERYWHERE.has(text) && texts.get(key) === text
    );
    assert.deepEqual(
      untranslated.map(([key]) => key),
      [],
      file
    );
  }
});
