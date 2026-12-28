import "server-only";
import type Stripe from "stripe";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { getPlan, getPlanAmount } from "@xsaas/app/config/constants/plans.ts";
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

import type { CheckoutDiscountAdmission, LegacyCheckoutRequest, LegacyCheckoutDependencies, LegacyCheckoutService } from "./contracts";
import { CHECKOUT_PROVIDER_RETRY_HORIZON_MS, stripeCheckoutDiscount } from "./policy";

export function legacyCheckoutIdentity(input: LegacyCheckoutRequest) {
  return { target: { workspaceId: input.teamId }, requestKey: `legacy:${input.requestKey}`, requestPayload: canonical(input) };
}

export function createLegacyCheckoutService({ discounts: service, resolveActor, resolveProduct, billingConfig, now }: LegacyCheckoutDependencies): LegacyCheckoutService {
  return { admit: admitLegacyCheckout, createSubscription: createLegacyCheckoutSubscription, verifyScope: verifyLegacyCheckoutScope };

  async function admitLegacyCheckout({ input, stripe, priceId, customerId }: {
    input: LegacyCheckoutRequest; stripe: Stripe; priceId: string; customerId: string;
  }) {
    const identity = legacyCheckoutIdentity(input);
    const receipt = await service.getAdmission(identity);
    if (receipt) {
      return receipt;
    }
    const [price, account] = await Promise.all([stripe.prices.retrieve(priceId), stripe.accounts.retrieve(null)]);
    const config = billingConfig();
    const scope: ProviderScope = { provider: "stripe", accountId: account.id, mode: config.mode };
    const plan = getPlan(input.planId);
    const amountMinor = getPlanAmount({ plan, interval: input.interval });
    const productId = typeof price.product === "string" ? price.product : price.product.id;
    const product = resolveProduct({ priceId, interval: input.interval });
    if (!config.scopeValid || (config.accountId && config.accountId !== account.id)
      || price.livemode !== (scope.mode === "live") || !price.active || price.unit_amount !== amountMinor || price.currency !== plan.currency
      || price.recurring?.interval !== input.interval || price.recurring.interval_count !== 1 || price.billing_scheme !== "per_unit"
      || price.transform_quantity || !product
      || product.price.amountMinor !== amountMinor || product.price.currency !== price.currency || product.price.interval !== input.interval) {
      throw new ActionError("billing_price_mismatch", "legacy_checkout_price_mismatch");
    }
    return service.admit({ context: {
      ...await resolveActor({ actorId: input.actorId }), actorId: input.actorId, target: identity.target,
      scope, productRef: { id: product.id, revision: product.revision }, productId, priceId,
      price: { amountMinor, currency: price.currency, interval: input.interval }, quantity: 1, customerId, selection: input.discount,
    }, requestKey: identity.requestKey, requestPayload: identity.requestPayload });
  }

  async function createLegacyCheckoutSubscription({ stripe, admission }: { stripe: Stripe; admission: CheckoutDiscountAdmission }) {
    const context = admission.checkoutContext;
    if (!context?.customerId || now() - admission.createdAt >= CHECKOUT_PROVIDER_RETRY_HORIZON_MS) {
      throw new ActionError("billing_provider_unavailable", "legacy_checkout_requires_reconciliation");
    }
    await verifyLegacyCheckoutScope({ stripe, admission });
    const discount = stripeCheckoutDiscount(admission.snapshot);
    return stripe.subscriptions.create({ customer: context.customerId, items: [{ price: context.priceId, quantity: context.quantity }],
      ...(discount ? { discounts: [discount] } : {}), payment_behavior: "default_incomplete",
      payment_settings: { save_default_payment_method: "on_subscription" }, expand: ["latest_invoice.confirmation_secret"],
      metadata: { teamId: context.target.workspaceId },
    }, { idempotencyKey: `team-subscription:${admission.admissionId}` });
  }

  async function verifyLegacyCheckoutScope({ stripe, admission }: { stripe: Stripe; admission: CheckoutDiscountAdmission }): Promise<void> {
    const account = await stripe.accounts.retrieve(null);
    const config = billingConfig();
    const scope = admission.checkoutContext?.scope;
    if (!scope || account.id !== scope.accountId || config.mode !== scope.mode || !config.scopeValid
      || (config.accountId && config.accountId !== account.id)) {
      throw new ActionError("billing_binding_conflict", "legacy_checkout_scope_changed");
    }
  }
}
