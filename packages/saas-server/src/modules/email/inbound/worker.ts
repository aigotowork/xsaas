import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { EmailReceiver } from "../contracts";

/** Maps the native one-use Routing stream; setReject is a permanent SMTP refusal. */
export async function handleEmailMessage({ message, receiver, receivedAt }: { message: ForwardableEmailMessage; receiver: EmailReceiver; receivedAt: string }): Promise<void> {
  try {
    await receiver.ingestEmail({
      envelopeFrom: message.from || null,
      envelopeTo: message.to,
      receivedAt,
      rawBytesHint: message.rawSize,
      raw: message.raw,
    });
  } catch (error) {
    const code = error instanceof ActionError ? error.code : null;
    message.setReject(code === "EMAIL_CONTENT_TOO_LARGE" ? "Message exceeds mailbox size limit"
      : code === "EMAIL_INVALID_INPUT" ? "Invalid mailbox recipient"
        : "Mailbox storage unavailable; resend later");
  }
}
