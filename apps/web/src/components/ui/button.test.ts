import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

import { Button } from "./button";

const SOURCE = join(import.meta.dirname, "../..");

test("a button does not send the form around it, unless it says so", () => {
  assert.match(renderToStaticMarkup(createElement(Button, null, "Open")), /type="button"/);
  assert.match(renderToStaticMarkup(createElement(Button, { type: "submit" }, "Save")), /type="submit"/);
});

test("a link dressed as a button gets no type", () => {
  const link = createElement("a", { href: "/files" }, "My Files");
  assert.doesNotMatch(renderToStaticMarkup(createElement(Button, { asChild: true }, link)), /type=/);
});

/** Every plain button tag that leaves out its type, which makes it send the form it lands in. */
function untypedButtons(path: string): string[] {
  const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === "button") {
      const isTyped = node.attributes.properties.some((prop) => prop.name?.getText() === "type");
      if (!isTyped) found.push(`${path}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

test("every plain button in the app names its type", () => {
  const files = readdirSync(SOURCE, { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".tsx"));
  assert.ok(files.length > 100);
  assert.deepEqual(
    files.flatMap((name) => untypedButtons(join(SOURCE, name))),
    []
  );
});
