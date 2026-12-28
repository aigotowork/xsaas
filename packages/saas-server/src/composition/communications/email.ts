/** @aiPurpose Compose one email invocation without retaining its D1 session or identities globally. */
import "server-only";
import { env } from "cloudflare:workers";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { createCloudflareEmailTransport, createEmailService, createLocalEmailLogger, renderTransactionalEmail, type EmailService } from "@xsaas/saas-server/modules/email/index.ts";
import { isLocalhost } from "@xsaas/saas-server/runtime/utils/is-local.ts";
import { hashInvitationToken } from "@xsaas/saas-server/modules/teams/tokens/index.ts";
import { createEmailRepo } from "@xsaas/saas-server/modules/email/repository/index.ts";
import { createTeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { createIdentityEmailRepo } from "@xsaas/saas-server/modules/identity/repository/recipients/index.ts";

export function createApplicationEmailService(): EmailService {
  const db = getDB();
  const config = getServerConfig();
  const teams = createTeamRepo({ db });
  const identities = createIdentityEmailRepo({ db });
  return createEmailService({
    repo: createEmailRepo({ db }),
    content: env.R2_BUCKET,
    cursor: env.KV_STORE,
    wakeup: async ({ kind, messageId, runAt }) => {
      await env.SCHEDULER_QUEUE.send({ type: kind === "parse" ? "email.parse" : "email.dispatch", payload: { messageId }, runAt });
    },
    transport: createCloudflareEmailTransport({ binding: env.EMAIL, simulated: isLocalhost }),
    config: { from: config.email.from, fromName: config.email.fromName, replyTo: config.email.replyTo, accountId: config.cloudflare.accountId },
    bindings: { email: !!env.EMAIL, content: !!env.R2_BUCKET, queue: !!env.SCHEDULER_QUEUE },
    simulated: isLocalhost,
    now: () => new Date(),
    renderTransactional: renderTransactionalEmail,
    logSimulation: createLocalEmailLogger({ simulated: isLocalhost }),
    identities: {
      verifiedRecipient: identities.verifiedRecipient,
      matchVerifiedAddress: identities.matchVerifiedAddress,
      async legacyContentExpiry({ payload }) {
        if (payload.template === "password-reset" || payload.template === "email-verification") {
          const { createApplicationAuthEmailProofs } = await import("@xsaas/saas-server/composition/identity/email-proofs.ts");
          const expiresAt = await createApplicationAuthEmailProofs().legacyContentExpiry({ payload });
          return expiresAt === null ? { state: "expired" } : { state: "valid", expiresAt };
        }
        if (payload.template === "team-invitation") {
          const token = await hashInvitationToken(payload.data.invitationToken);
          const invitation = await teams.findInvitation({ tokenHash: token });
          return invitation && !invitation.acceptedAt && invitation.expiresAt && invitation.expiresAt.getTime() > Date.now()
            ? { state: "valid", expiresAt: invitation.expiresAt.toISOString() } : { state: "expired" };
        }
        return { state: "valid", expiresAt: null };
      },
    },
  });
}
