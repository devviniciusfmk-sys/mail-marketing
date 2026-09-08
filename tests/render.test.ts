import test from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env, {
  DATABASE_URL: "postgresql://unused:unused@localhost/unused",
  SESSION_SECRET: "test-only-session-secret-at-least-32-chars",
  SMTP_HOST: "localhost", SMTP_FROM_EMAIL: "sender@example.test",
});

test("template content supports whitespace and preserves literal replacement characters", async () => {
  const { renderEmail } = await import("../src/lib/render");
  for (const slot of ["{{content}}", "{{ content }}"]) {
    const result = renderEmail({ subject: "Hello {{name}}", bodyHtml: "<p>$& offer</p>",
      templateHtml: `<article>${slot}</article>`, contentType: "html" }, {
      name: "Alice", email: "alice@example.test", unsubscribeUrl: "http://localhost:3000/unsubscribe/test",
      sendToken: "test", trackOpens: true, trackClicks: true,
    });
    assert.match(result.html, /<article><p>\$& offer<\/p><\/article>/);
    assert.equal(result.subject, "Hello Alice");
    assert.match(result.html, /\/t\/o\/test/);
    assert.match(result.html, /href="http:\/\/localhost:3000\/unsubscribe\/test"/);
    assert.doesNotMatch(result.html, /\/t\/c\/test/);
  }
});

test("marketing links are tracked while unsubscribe stays direct", async () => {
  const { rewriteLinksForClickTracking } = await import("../src/lib/render");
  const result = rewriteLinksForClickTracking('<a href="https://example.test/offer">Offer</a><a href="https://example.test/unsub">Leave</a>', "token", "https://example.test/unsub");
  assert.match(result, /\/t\/c\/token\?url=/);
  assert.match(result, /href="https:\/\/example.test\/unsub"/);
});

test("only definitive recipient errors are classified as hard bounces", async () => {
  const { isHardBounce } = await import("../src/lib/mailer");
  assert.equal(isHardBounce({ command: "RCPT TO", responseCode: 550, response: "550 5.1.1 User unknown" }), true);
  for (const error of [
    { command: "AUTH PLAIN", responseCode: 535, response: "535 5.7.8 Invalid credentials" },
    { command: "RCPT TO", responseCode: 450, response: "450 4.2.0 Try later" },
    { command: "RCPT TO", responseCode: 550, response: "550 5.7.1 Policy rejection" },
    new Error("Connection timed out"),
  ]) assert.equal(isHardBounce(error), false);
});
