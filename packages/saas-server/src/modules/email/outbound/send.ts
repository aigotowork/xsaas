/** @aiPurpose Dispatches durable mail without repeating uncertain transport effects. */
import type { EmailWorker, EmailTransportResult } from "../contracts";
import "server-only";
import type { EmailDependencies } from "../ports";
import { selectEmailRetry } from "../rules";

import { createBase64UrlToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { emailStorageFailure } from "../errors";
import { createEmailEvents } from "./events";
import { createOutboundService } from "./service";
import { markStaleOutboundEmail } from "./attempts";

export function createEmailDispatcher(dependencies: EmailDependencies): Pick<EmailWorker, "dispatchEmail"> {
  const { reconcileEmailDelivery } = createEmailEvents(dependencies);
  const { readPreparedEmail } = createOutboundService(dependencies);
  return { dispatchEmail };

  /** @aiPurpose Dispatches one accepted message. @aiUsage Queue retries may re-enter this function; only a fresh atomic claim authorizes EMAIL.send. */
  async function dispatchEmail({ messageId }: { messageId: string }): Promise<void> {
    const message = await dependencies.repo.findMessage({ messageId }).catch(emailStorageFailure);
    if (!message || message.direction !== "outbound") {
      return;
    }
    if (message.submission === "sending") {
      await markStaleOutboundEmail({ message, dependencies });
      return;
    }
    if (message.submission !== "pending" || selectEmailRetry({ submission: message.submission, attempts: message.sendGeneration })) {
      return;
    }
    if (message.contentExpiresAt.getTime() <= dependencies.now().getTime()) {
      await dependencies.repo.markPendingSendExpired({ messageId: message.id, now: dependencies.now() }).catch(emailStorageFailure);
      return;
    }
    if (!message.preparedKey || message.bodyState !== "ready" || message.purgingAt) {
      return;
    }
    // Content loading may safely retry before acquiring irreversible send rights.
    const prepared = await readPreparedEmail(message.preparedKey);
    const claimToken = createBase64UrlToken(24);
    const claim = await dependencies.repo.claimOutboundAttempt({
      messageId: message.id, sendGeneration: message.sendGeneration, claimToken, now: dependencies.now(),
    }).catch(emailStorageFailure);
    if (!claim) {
      return;
    }
    let result: EmailTransportResult;
    if (message.contentExpiresAt.getTime() <= dependencies.now().getTime()) {
      result = { kind: "not-accepted", code: "EMAIL_CONTENT_EXPIRED", retryAfterSeconds: null };
    } else {
      result = await dependencies.transport(prepared.builder);
    }
    const completion = planTransportResult({ result, attemptNo: claim.attemptNo });
    try {
      await finishOutboundAttempt({ messageId, claimToken, ...completion });
    } catch {
      // The platform effect may already have happened. Keep its claim, and let recovery mark unknown.
      console.error("email.result-persistence-failed", { messageId, attemptNo: claim.attemptNo });
      return;
    }
    if (result.kind === "accepted") {
      await reconcileEmailDelivery({ providerMessageId: result.providerMessageId }).catch(() => {
        console.error("email.delivery-reconciliation-pending", { messageId });
      });
    }
  }

  async function finishOutboundAttempt({ messageId, claimToken, result, retryAt }: {
    messageId: string; claimToken: string; result: EmailTransportResult; retryAt: Date | null;
  }): Promise<void> {
    const outcome = result.kind === "simulated" ? "not-accepted" : result.kind;
    await dependencies.repo.finishOutboundAttempt({
      messageId, claimToken, outcome,
      submission: result.kind === "simulated" ? "simulated" : retryAt ? "pending" : result.kind,
      providerMessageId: result.kind === "accepted" ? result.providerMessageId : null,
      failureCode: result.kind === "unknown" || result.kind === "not-accepted" ? result.code : null,
      attemptErrorCode: result.kind === "simulated" ? "EMAIL_SIMULATED"
        : result.kind === "unknown" || result.kind === "not-accepted" ? result.code : null,
      retryAt, now: dependencies.now(),
    });
  }

  function planTransportResult({ result, attemptNo }: { result: EmailTransportResult; attemptNo: number }): { result: EmailTransportResult; retryAt: Date | null } {
    if (result.kind !== "not-accepted" || result.retryAfterSeconds === null) {
      return { result, retryAt: null };
    }
    const refusal = selectEmailRetry({ submission: result.kind, attempts: attemptNo });
    if (refusal) {
      return { result: { ...result, code: refusal, retryAfterSeconds: null }, retryAt: null };
    }
    return { result, retryAt: new Date(dependencies.now().getTime() + Math.max(60, result.retryAfterSeconds) * 1000) };
  }
}
