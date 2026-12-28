import "server-only";
import type Stripe from "stripe";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { ProviderScope, ProviderScopeConfiguration } from "./contracts";

export async function stripeScope({ stripe, config }: { stripe: Stripe; config: ProviderScopeConfiguration }): Promise<ProviderScope> {
  const account = await stripe.accounts.retrieve(null);
  if (!config.scopeValid || (config.accountId && config.accountId !== account.id)) {
    throw new ActionError("billing_binding_conflict", "configured_provider_scope_mismatch");
  }
  return { provider: "stripe", accountId: account.id, mode: config.mode };
}
