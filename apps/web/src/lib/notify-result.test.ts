import assert from "node:assert/strict";
import { test } from "node:test";

import { notSentTo } from "./notify-result";

test("every mail went out: nothing to report", () => {
  assert.equal(notSentTo({ notifiedRecipients: ["a@example.test"], failedRecipients: [] }), null);
});

test("the addresses that got no mail are named and counted", () => {
  assert.deepEqual(
    notSentTo({ notifiedRecipients: ["a@example.test"], failedRecipients: ["b@example.test", "c@example.test"] }),
    { sent: 1, failed: 2, emails: "b@example.test, c@example.test" }
  );
});
