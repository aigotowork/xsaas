import { beforeEach, expect, test, vi } from "vitest";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

vi.mock("server-only", () => ({}));
const ingest = vi.hoisted(() => vi.fn());
const { handleEmailMessage } = await import("../../inbound/worker");

beforeEach(() => { ingest.mockReset(); });

test("the Routing invocation waits for durable reception and never forwards or replies", async () => {
  const pending = Promise.withResolvers<{ disposition: "stored"; messageId: string; conversationId: string }>();
  ingest.mockReturnValue(pending.promise);
  const message = routingMessage();
  let completed = false;
  const work = handleEmailMessage({ message, receiver: { ingestEmail: ingest }, receivedAt: "2026-11-02T12:00:00.000Z" }).then(() => { completed = true; });
  await Promise.resolve();
  expect(completed).toBe(false);
  expect(ingest).toHaveBeenCalledWith(expect.objectContaining({ raw: message.raw, envelopeFrom: message.from, envelopeTo: message.to }));
  pending.resolve({ disposition: "stored", messageId: "m", conversationId: "c" });
  await work;
  expect(message.setReject).not.toHaveBeenCalled();
  expect(message.forward).not.toHaveBeenCalled();
  expect(message.reply).not.toHaveBeenCalled();
});

test.each([
  { error: new Error("D1 fault"), reason: "Mailbox storage unavailable; resend later" },
  { error: new ActionError("EMAIL_CONTENT_TOO_LARGE", "EMAIL_CONTENT_TOO_LARGE"), reason: "Message exceeds mailbox size limit" },
  { error: new ActionError("EMAIL_INVALID_INPUT", "EMAIL_INVALID_INPUT"), reason: "Invalid mailbox recipient" },
])("caught failure uses a permanent SMTP rejection: $reason", async ({ error, reason }) => {
  ingest.mockRejectedValue(error);
  const message = routingMessage();
  await handleEmailMessage({ message, receiver: { ingestEmail: ingest }, receivedAt: "2026-11-02T12:00:00.000Z" });
  expect(message.setReject).toHaveBeenCalledExactlyOnceWith(reason);
});

function routingMessage() {
  return {
    from: "visitor@example.net", to: "support@example.org", raw: new Blob(["\r\nbody"]).stream(),
    rawSize: 6, headers: new Headers(), setReject: vi.fn(), forward: vi.fn(), reply: vi.fn(),
  } satisfies ForwardableEmailMessage;
}
