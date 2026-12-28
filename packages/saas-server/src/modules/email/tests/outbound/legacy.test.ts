/** @aiPurpose Preserve original queue identity and proof lifetime while preventing replay or failed lookup from authorizing new mail. */
import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { EmailRequestLookup, EmailSender, EmailSendJobPayload, TransactionalEmailSender } from "../../contracts";
import type { EmailDependencies } from "../../ports";
import { createLegacyEmailAdmission } from "../../outbound/legacy";

vi.mock("server-only", () => ({}));

const requestedAt = "2026-11-03T00:00:00.000Z";
const expiresAt = "2026-11-03T00:01:00.000Z";
const command = {
  queueMessageId: "original-queue-id", requestedAt,
  payload: { to: "recipient@example.org", template: "password-reset", locale: DEFAULT_LOCALE, data: { resetToken: "native-proof", username: "Recipient" } } satisfies EmailSendJobPayload,
};
const key = { source: { kind: "legacy-email-queue", id: "email.send" }, requestKey: command.queueMessageId };

function fixture() {
  const findEmailRequest = vi.fn<EmailSender["findEmailRequest"]>().mockResolvedValue({ state: "not-found" });
  const legacyContentExpiry = vi.fn<EmailDependencies["identities"]["legacyContentExpiry"]>().mockResolvedValue({ state: "valid", expiresAt });
  const submitTransactionalEmail = vi.fn<TransactionalEmailSender["submitTransactionalEmail"]>().mockResolvedValue({
    disposition: "created",
    receipt: { messageId: "original-message", conversationId: null, acceptedAt: requestedAt, submission: "pending", delivery: "unobserved", queue: "pending", providerMessageId: null, failureCode: null },
  });
  const worker = createLegacyEmailAdmission({ sender: { findEmailRequest }, identities: { legacyContentExpiry }, transactional: { submitTransactionalEmail } });
  return { ...worker, findEmailRequest, legacyContentExpiry, submitTransactionalEmail };
}

test("native proof admission retains the original key, time, token and exact absolute expiry", async () => {
  const email = fixture();
  await email.acceptLegacyEmail(command);
  expect(email.findEmailRequest).toHaveBeenCalledExactlyOnceWith(key);
  expect(email.legacyContentExpiry).toHaveBeenCalledExactlyOnceWith({ payload: command.payload });
  expect(email.submitTransactionalEmail).toHaveBeenCalledExactlyOnceWith({ ...key, requestedAt, payload: command.payload, contentExpiresAt: expiresAt });
});

const retained: EmailRequestLookup[] = [
  { state: "found", receipt: { messageId: "original-message", conversationId: null, acceptedAt: requestedAt, submission: "unknown", delivery: "unobserved", queue: "pending", providerMessageId: null, failureCode: "EMAIL_ATTEMPT_LOST" } },
  { state: "retired", messageId: "original-message", conversationId: null, acceptedAt: requestedAt, retiredAt: expiresAt },
];

test.each(retained)("a $state original request is resolved before any native proof read", async (lookup) => {
  const email = fixture();
  email.findEmailRequest.mockResolvedValue(lookup);
  await email.acceptLegacyEmail(command);
  expect(email.legacyContentExpiry).not.toHaveBeenCalled();
  expect(email.submitTransactionalEmail).not.toHaveBeenCalled();
});

test("a missing or expired native proof does not authorize mail", async () => {
  const email = fixture();
  email.legacyContentExpiry.mockResolvedValue({ state: "expired" });
  await email.acceptLegacyEmail(command);
  expect(email.submitTransactionalEmail).not.toHaveBeenCalled();
});

test("an unreadable original request does not become absence or start proof admission", async () => {
  const email = fixture();
  const failure = new Error("primary read unavailable");
  email.findEmailRequest.mockRejectedValue(failure);
  await expect(email.acceptLegacyEmail(command)).rejects.toBe(failure);
  expect(email.legacyContentExpiry).not.toHaveBeenCalled();
  expect(email.submitTransactionalEmail).not.toHaveBeenCalled();
});

test("a failed native proof read cannot become a new lifetime", async () => {
  const email = fixture();
  const failure = new Error("native authority unavailable");
  email.legacyContentExpiry.mockRejectedValue(failure);
  await expect(email.acceptLegacyEmail(command)).rejects.toBe(failure);
  expect(email.submitTransactionalEmail).not.toHaveBeenCalled();
});
