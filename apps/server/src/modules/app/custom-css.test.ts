import assert from "node:assert/strict";
import { test } from "node:test";

import { CUSTOM_CSS_MAX_LENGTH, sanitizeCss } from "./custom-css";

test("strips imports, outside urls and expressions, keeps the rest", () => {
  const input = [
    '@import url("https://evil.test/x.css");',
    ".a{background:url(https://evil.test/p.png)}",
    ".b{width:expression(1)}",
    ".c{color:red;background:url(/api/app/background)}",
    ".d{background:url(//evil.test/p.png)}",
    ".e{behavior:url(x.htc)}",
  ].join("\n");
  const out = sanitizeCss(input);
  assert.ok(!/@import/.test(out));
  assert.ok(!/evil\.test/.test(out));
  assert.ok(!/expression\(/.test(out));
  assert.ok(!/behavior/.test(out));
  assert.ok(out.includes(".c{color:red;background:url(/api/app/background)}"));
});

test("caps the length", () => {
  assert.equal(sanitizeCss("a".repeat(CUSTOM_CSS_MAX_LENGTH + 5000)).length, CUSTOM_CSS_MAX_LENGTH);
});

test("cannot break out of the style element", () => {
  const out = sanitizeCss(".a{color:red}</style><script>alert(1)</script><style>");
  assert.ok(!out.includes("<"), out);
  assert.ok(!/<\/style/i.test(out));
  assert.ok(out.includes(".a{color:red}"));
});

test("sees through CSS escape sequences", () => {
  const out = sanitizeCss(
    ".a{background:\\75rl(https://evil.test/b.png)} @\\69mport url(x); .b{c:\\\\75rl(https://evil.test)}"
  );
  assert.ok(!/evil\.test/.test(out), out);
  assert.ok(!/@import/i.test(out));
  assert.ok(!out.includes("\\75"), out);
});

test("keeps the child combinator", () => {
  assert.equal(sanitizeCss(".a > .b{color:red}"), ".a > .b{color:red}");
});

test("removing one thing never leaves another behind", () => {
  for (const css of [
    '@im@import;port "https://evil.test/x.css";',
    "@im<!--port 'https://evil.test/x.css';",
    ".a{width:expres<!--sion(1)}",
    ".a{beha@import;vior:url(/x.htc)}",
  ]) {
    assert.doesNotMatch(sanitizeCss(css), /@import|expression\(|behavior/i, css);
  }
});

test("no way of writing an address outside gets through", () => {
  for (const css of [
    ".a{background:url(https://evil.test/p.png",
    '.a{background:url("https://evil.test/p.png"',
    '.a{background:url("/\t/evil.test/p.png")}',
    ".a{background:url(/\\9 /evil.test/p.png)}",
    ".a{background:url(/\\/evil.test/p.png)}",
    '.a{background:image-set("https://evil.test/p.png" 1x)}',
    ".a{background:-webkit-image-set('https://evil.test/p.png' 1x)}",
    '.a{background:src("https://evil.test/p.png")}',
    ".a{background:uurl(x)rl(https://evil.test/p.png)}",
  ]) {
    assert.doesNotMatch(sanitizeCss(css), /url\(|image-set\(|src\(/i, css);
  }
});

test("addresses of the installation and pictures in the text stay, with quotes or without", () => {
  const css = `.a{background:url("/api/app/background")}.b{background:url( '/x.png' )}.c{background:url("data:image/png;base64,AA==")}`;
  assert.equal(sanitizeCss(css), css);
});
