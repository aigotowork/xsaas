/** @aiPurpose Assemble native email tests on local D1/R2 with an explicitly supplied transport. */
import { env } from "cloudflare:workers";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { createEmailService, createLocalEmailLogger, type EmailDependencies } from "@xsaas/saas-server/modules/email/index.ts";
import { createEmailRepo } from "@xsaas/saas-server/modules/email/repository/index.ts";
import { createIdentityEmailRepo } from "@xsaas/saas-server/modules/identity/repository/recipients/index.ts";

export interface EmailFixtureOverrides extends Partial<EmailDependencies> {
  db?: ReturnType<typeof getDB>;
}

export function createEmailFixture(overrides: EmailFixtureOverrides = {}) {
  const { db: databaseOverride, repo: repoOverride, ...dependenciesOverrides } = overrides;
  const db = databaseOverride ?? getDB();
  const simulated = overrides.simulated ?? false;
  const config = getServerConfig();
  const repo = repoOverride ?? createEmailRepo({ db });
  const identities = createIdentityEmailRepo({ db });
  const dependencies: EmailDependencies = {
    repo, content: env.R2_BUCKET, cursor: env.KV_STORE,
    config: { from: config.email.from, fromName: config.email.fromName, replyTo: config.email.replyTo, accountId: config.cloudflare.accountId },
    bindings: { email: true, content: true, queue: true },
    simulated, now: () => new Date(),
    wakeup: async ({ kind, messageId, runAt }) => {
      await env.SCHEDULER_QUEUE.send({ type: kind === "parse" ? "email.parse" : "email.dispatch", payload: { messageId }, runAt });
    },
    transport: async () => ({ kind: "simulated" }),
    renderTransactional: async (payload) => ({ to: payload.to, subject: payload.template, text: JSON.stringify(payload.data) }),
    logSimulation: createLocalEmailLogger({ simulated }),
    identities: {
      verifiedRecipient: identities.verifiedRecipient,
      matchVerifiedAddress: identities.matchVerifiedAddress,
      legacyContentExpiry: async () => ({ state: "expired" }),
    },
    ...dependenciesOverrides,
  };
  return { service: createEmailService(dependencies), repo };
}
