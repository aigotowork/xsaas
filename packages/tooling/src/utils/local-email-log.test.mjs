import { describe, expect, test } from "vitest";

import { selectLocalEmailMessages } from "./local-email-log.mjs";

function inlineEmail({ email, text }) {
  return `=== verification email - logged, not sent (localhost) ===\nTo: ${email}\nSubject: Verify your email\n\n${text}\n=== end of email ===`;
}

describe("local email log messages", () => {
  test("selects complete inline messages for the exact recipient, newest first", () => {
    const email = "requested@example.com";
    const log = [
      inlineEmail({ email, text: "first\nhttps://preview.example.test/verify-email?token=first" }),
      inlineEmail({ email: "another@example.com", text: "https://preview.example.test/verify-email?token=other" }),
      inlineEmail({ email, text: "second\nhttps://preview.example.test/reset-password?token=second" }),
    ].join("\n");
    const messages = selectLocalEmailMessages({ log, email });
    expect(messages).toHaveLength(2);
    expect(messages.every((message) => message.kind === "inline")).toBe(true);
    expect(messages[0].value).toContain("token=second");
    expect(messages[1].value).toContain("token=first");
    expect(JSON.stringify(messages)).not.toContain("token=other");
  });

  test("does not mistake another message's body for recipient headers", () => {
    const email = "requested@example.com";
    const log = inlineEmail({ email: "another@example.com", text: `To: ${email}\nText: /tmp/another.txt` });
    expect(selectLocalEmailMessages({ log, email })).toEqual([]);
  });

  test("waits for a complete console block, including indented Windows line endings", () => {
    const email = "requested@example.com";
    const complete = inlineEmail({ email, text: "https://preview.example.test/verify-email?token=complete" });
    expect(selectLocalEmailMessages({ log: complete.replace("=== end of email ===", ""), email })).toEqual([]);
    const indented = complete.split("\n").map((line) => `  ${line}`).join("\r\n");
    expect(selectLocalEmailMessages({ log: indented, email })).toHaveLength(1);
  });

  test("retains legacy text-file messages and never crosses recipient boundaries", () => {
    const email = "requested@example.com";
    const log = `To: ${email}\nSubject: first\n\nText: /tmp/first.txt\nTo: ${email}\nSubject: missing text file\nTo: another@example.com\nText: /tmp/another.txt\nTo: ${email}\nSubject: last\nText: /tmp/last.txt`;
    expect(selectLocalEmailMessages({ log, email })).toEqual([
      { kind: "file", value: "/tmp/last.txt" },
      { kind: "file", value: "/tmp/first.txt" },
    ]);
  });

  test("bounds legacy headers and stops before a following inline block", () => {
    const email = "requested@example.com";
    const log = [
      `To: ${email}\nSubject: missing path\n\nHeader: third\nHeader: fourth\nHeader: fifth\nText: /tmp/too-late.txt`,
      `To: ${email}\nSubject: interrupted`,
      inlineEmail({ email: "another@example.com", text: "Text: /tmp/private.txt" }),
      inlineEmail({ email, text: "Complete original message" }),
    ].join("\n");
    expect(selectLocalEmailMessages({ log, email })).toEqual([{ kind: "inline", value: "\nComplete original message" }]);
  });
});
