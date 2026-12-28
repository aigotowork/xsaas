/** @aiPurpose Admit old queued payloads without refreshing their original secret lifetime. */
import "server-only";
import type { EmailDependencies } from "../ports";
import type { EmailSender, TransactionalEmailSender, EmailWorker } from "../contracts";

/** @aiPurpose Admit retained queue work once. @aiUsage Look up the original key before requesting a read-only proof lifetime; never mint or redeem a token. */
export function createLegacyEmailAdmission({ identities, sender, transactional }: {
  identities: Pick<EmailDependencies["identities"], "legacyContentExpiry">;
  sender: Pick<EmailSender, "findEmailRequest">;
  transactional: Pick<TransactionalEmailSender, "submitTransactionalEmail">;
}): Pick<EmailWorker, "acceptLegacyEmail"> {
  return { acceptLegacyEmail };

  async function acceptLegacyEmail({ payload, queueMessageId, requestedAt }: Parameters<EmailWorker["acceptLegacyEmail"]>[0]): Promise<void> {
    const key = { source: { kind: "legacy-email-queue", id: "email.send" }, requestKey: queueMessageId };
    if ((await sender.findEmailRequest(key)).state !== "not-found") {
      return;
    }
    const expiry = await identities.legacyContentExpiry({ payload });
    if (expiry.state === "expired") {
      return;
    }
    await transactional.submitTransactionalEmail({ ...key, requestedAt, payload, contentExpiresAt: expiry.expiresAt });
  }
}
