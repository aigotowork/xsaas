/** @aiPurpose Select concrete Better Auth dependencies inside the current request/task lifetime. */
import "server-only";
import { createAuthMaintenanceRepo, type AuthMaintenanceRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { applicationIdentity } from "@xsaas/app/server/auth.ts";
import type { AuthServer } from "./auth-server";
import type { StripeWebhookPlugin } from "@xsaas/saas-server/modules/identity/auth/stripe/webhook.ts";

export function createApplicationAuth(): AuthServer {
  return applicationIdentity.createAuth({ db: getDB(), stripeWebhookPlugin: null });
}

/** @aiPurpose Assemble signature-only Stripe ingress. @aiUsage HTTP composition supplies the endpoint-only plugin for this request. */
export function createApplicationStripeWebhookAuth({ stripeWebhookPlugin }: { stripeWebhookPlugin: StripeWebhookPlugin }): AuthServer {
  return applicationIdentity.createAuth({ db: getDB(), stripeWebhookPlugin });
}
export function createApplicationAuthMaintenance(): AuthMaintenanceRepo {
  return createAuthMaintenanceRepo({ db: getDB() });
}

