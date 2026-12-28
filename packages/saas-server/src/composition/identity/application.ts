/** @aiPurpose Require one selected native Auth factory without retaining invocation resources. */
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { AuthServer } from "./auth-server";
import type { StripeWebhookPlugin } from "@xsaas/saas-server/modules/identity/auth/stripe/webhook.ts";

export interface ApplicationIdentity {
  createAuth(input: { db: ReturnType<typeof getDB>; stripeWebhookPlugin: StripeWebhookPlugin | null }): AuthServer;
}
