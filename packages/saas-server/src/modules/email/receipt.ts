/** @aiPurpose Project immutable email acceptance facts without exposing stored content. */
import type { EmailReceipt } from "./contracts";
import type { EmailMessage } from "./model";

type EmailReceiptSource = Pick<EmailMessage, "id" | "conversationId" | "acceptedAt" | "createdAt" | "submission" | "delivery" | "dispatchCount" | "providerMessageId" | "failureCode">;

export function emailReceipt(message: EmailReceiptSource): EmailReceipt {
  return {
    messageId: message.id,
    conversationId: message.conversationId,
    acceptedAt: (message.acceptedAt ?? message.createdAt).toISOString(),
    submission: message.submission ?? "pending",
    delivery: message.delivery ?? "unobserved",
    queue: message.dispatchCount > 0 ? "dispatched" : "pending",
    providerMessageId: message.providerMessageId,
    failureCode: message.failureCode,
  };
}
