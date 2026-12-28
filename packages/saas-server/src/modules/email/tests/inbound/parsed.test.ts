import { describe, expect, test, vi } from "vitest";
import { EMAIL_BODY_MAX_BYTES, EMAIL_MAX_ATTACHMENTS, EMAIL_RAW_MAX_BYTES } from "../../constants";

vi.mock("server-only", () => ({}));
const { parseInboundBytes } = await import("../../inbound/parsed");
const { readInboundBytes } = await import("../../inbound/raw");

describe("bounded MIME interpretation", () => {
  test("decodes bytes and keeps HTML-only content out of the displayed text", async () => {
    const plain = await parseInboundBytes(encoded("From: sender@example.net\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n5L2g5aW9"));
    expect(plain.text).toBe("你好");
    const html = await parseInboundBytes(encoded("Content-Type: text/html\r\n\r\n<script>alert(1)</script><b>Only HTML</b>"));
    expect(html.text).toBe("");
  });

  test.each([
    "From: first@example.net, second@example.net\r\n",
    "From: first@example.net\r\nFrom: second@example.net\r\n",
  ])("ambiguous From cannot become an automatic reply address", async (headers) => {
    const result = await parseInboundBytes(encoded(`${headers}\r\nbody`));
    expect(result).toMatchObject({ headerFrom: null, replyAddress: null, ambiguousFrom: true });
  });

  test("explicit ambiguous Reply-To suppresses From fallback", async () => {
    const result = await parseInboundBytes(encoded("From: sender@example.net\r\nReply-To: first@example.net, second@example.net\r\n\r\nbody"));
    expect(result).toMatchObject({ headerFrom: "sender@example.net", replyAddress: null, ambiguousReply: true });
  });

  test("body and attachment budgets fail the complete projection", async () => {
    await expect(parseInboundBytes(encoded(`Content-Type: text/plain\r\n\r\n${"a".repeat(EMAIL_BODY_MAX_BYTES + 1)}`))).rejects.toMatchObject({ code: "EMAIL_PARSE_LIMIT" });
    const parts = Array.from({ length: EMAIL_MAX_ATTACHMENTS + 1 }, () => "--bound\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment\r\n\r\nx\r\n").join("");
    await expect(parseInboundBytes(encoded(`Content-Type: multipart/mixed; boundary=bound\r\n\r\n${parts}--bound--\r\n`))).rejects.toMatchObject({ code: "EMAIL_PARSE_LIMIT" });
  });

  test("actual raw bytes enforce the limit and cancel further input", async () => {
    let cancelled = false;
    const raw = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new Uint8Array(EMAIL_RAW_MAX_BYTES + 1)); },
      cancel() { cancelled = true; },
    });
    await expect(readInboundBytes(raw)).rejects.toMatchObject({ code: "EMAIL_CONTENT_TOO_LARGE" });
    expect(cancelled).toBe(true);
  });

  test("one consumption preserves binary octets and produces a stable fingerprint", async () => {
    const bytes = Uint8Array.of(0, 255, 13, 10, 128);
    const input = new Blob([bytes]);
    const first = await readInboundBytes(input.stream());
    const second = await readInboundBytes(input.stream());
    expect(first.content).toEqual(bytes);
    expect(first.fingerprint).toBe(second.fingerprint);
  });
});

function encoded(value: string): ArrayBuffer {
  return new TextEncoder().encode(value).buffer;
}
