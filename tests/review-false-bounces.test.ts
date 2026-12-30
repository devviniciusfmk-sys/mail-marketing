// The review query must stay read-only and must not list a real recipient
// bounce just because a later campaign stored an empty error.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const sqlPath = join(dirname(fileURLToPath(import.meta.url)), "../scripts/review-false-bounces.sql");
const sql = readFileSync(sqlPath, "utf8");
const body = sql.replace(/--.*$/gm, "");

test("the bounce review query only reads", () => {
  assert.doesNotMatch(body, /\b(insert|update|delete|truncate|alter|drop|create|grant|revoke)\b/i);
});

test("a later empty send does not list a real 5.1.1 bounce", () => {
  assert.match(body, /not\s+exists/i);
  assert.match(body, /campaign_sends prior/);
  // 10 is first so 5.1.10 is not read as 5.1.1. 1, 2, 3 and 6 are the other
  // recipient statuses. The status has to follow the SMTP reply code.
  assert.match(body, /\[0-9\]\{3\}\[ -\]5\\.1\\\.\(10\|1\|2\|3\|6\)/);
});
