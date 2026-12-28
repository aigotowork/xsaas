/** @aiPurpose Persist transactional mail in Fieldnotes and capture delivery on its local origin. */
import "server-only";

import { env } from "cloudflare:workers";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createOutboundService } from "@xsaas/saas-server/modules/email/outbound/service.ts";
import { createTransactionalEmails } from "@xsaas/saas-server/modules/email/outbound/transactional.ts";
import { createLocalEmailLogger } from "@xsaas/saas-server/modules/email/outbound/local.ts";
import { renderTransactionalEmail } from "@xsaas/saas-server/modules/email/outbound/templates.tsx";
import { isLocalhost } from "@xsaas/saas-server/runtime/utils/is-local.ts";
import { createEmailRepo } from "@xsaas/saas-server/modules/email/repository/index.ts";
import { createIdentityEmailRepo } from "@xsaas/saas-server/modules/identity/repository/recipients/index.ts";

export function createFieldnotesEmail() {
  if (!isLocalhost) {
    throw new ActionError("SERVICE_UNAVAILABLE", { key: "Client.Errors.unexpected" });
  }
  const db = getDB();
  const identities = createIdentityEmailRepo({ db });
  const { email } = getServerConfig();
  const outbound = createOutboundService({
    repo: createEmailRepo({ db }), content: env.R2_BUCKET,
    wakeup: () => Promise.reject(new Error("Fieldnotes has no external delivery queue")),
    config: { from: email.from, fromName: email.fromName, replyTo: email.replyTo },
    simulated: true,
    now: () => new Date(),
    renderTransactional: renderTransactionalEmail,
    logSimulation: createLocalEmailLogger({ simulated: true }),
    identities: { verifiedRecipient: identities.verifiedRecipient },
  });
  return createTransactionalEmails(outbound);
}
