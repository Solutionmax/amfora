import assert from "node:assert/strict";
import { test } from "node:test";

import { imageTag } from "./embed-code";

test("a file name cannot end the attribute it stands in", () => {
  assert.equal(
    imageTag("https://files.example.com/e/1", 'a "big" <b> & c.png'),
    '<img src="https://files.example.com/e/1" alt="a &#34;big&#34; &#60;b&#62; &#38; c.png" />'
  );
});
