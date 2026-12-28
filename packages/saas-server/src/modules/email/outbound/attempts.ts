/** @aiPurpose Recover uncertain sends without granting another provider attempt. */
import "server-only";
import type { EmailMessage } from "../model";
import type { EmailDependencies } from "../ports";
import { selectStaleEmailAttempt } from "../rules";

export async function markStaleOutboundEmail({ message, dependencies }: {
  message: EmailMessage; dependencies: EmailDependencies;
}): Promise<void> {
  const now = dependencies.now();
  const claimToken = selectStaleEmailAttempt({ message, now });
  if (!claimToken) {
    return;
  }
  await dependencies.repo.finishOutboundAttempt({
    messageId: message.id, claimToken, outcome: "unknown", submission: "unknown",
    providerMessageId: null, failureCode: "EMAIL_ATTEMPT_LOST", attemptErrorCode: "EMAIL_ATTEMPT_LOST",
    retryAt: null, now,
  });
}
