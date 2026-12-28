import "server-only";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { fulfillmentQuerySchema, fulfillmentLookupSchema, fulfillmentAttemptQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/commerce.ts";
import { selectFulfillmentPhase } from "../commerce/fulfillment-summary";
import { selectPaymentGrants } from "../fulfillment/selector";
import type { FulfillmentQueryInput, FulfillmentAttemptQueryInput } from "./commerce-contracts";
import type { BillingQueryScope } from "./contracts";
const MAX_RELATION_EFFECTS = 10_000;
export async function listAdminFulfillments({ input, runtime }: { input: FulfillmentQueryInput; runtime: CommerceRuntime }) {
  fulfillmentQuerySchema.parse(input);
  const relation = input.paymentFactId ? await paymentEffectRelation({ input, runtime }) : null;
  const page = await runtime.repo.queries.listFulfillments({ input, relation, now: runtime.now });
  return { ...page, items: page.items.map((row) => ({ ...row, phase: selectFulfillmentPhase({ status: row.status, dueAt: row.dueAt, nextAttemptAt: row.nextAttemptAt, now: runtime.now }) })) };
}
export async function getAdminFulfillment({ input, runtime }: { input: { fulfillmentId: string; scope: BillingQueryScope }; runtime: CommerceRuntime }) {
  fulfillmentLookupSchema.parse(input);
  const page = await listAdminFulfillments({ input: { ...input, page: { limit: 1 } }, runtime });
  return page.items[0] ?? null;
}
export async function listAdminFulfillmentAttempts({ input, runtime }: { input: FulfillmentAttemptQueryInput; runtime: CommerceRuntime }) {
  return runtime.repo.queries.listAttempts({ input: fulfillmentAttemptQuerySchema.parse(input), now: runtime.now });
}
async function paymentEffectRelation({ input, runtime }: { input: FulfillmentQueryInput; runtime: CommerceRuntime }) {
  const row = await runtime.repo.queries.readEffectPayment({ input });
  if (!row) { return { keys: [], limitations: ["payment_fact_not_found_in_scope"] }; }
  if (!row.paid) { return { keys: [], limitations: ["confirmed_payment_not_available"] }; }
  try {
    const keys = selectPaymentGrants({ purchase: { ...row.purchase, cancelAt: null }, fact: row.paid, registry: runtime.registry }).map((effect) => effect.key);
    return keys.length > MAX_RELATION_EFFECTS ? { keys: [], limitations: ["payment_relation_limit_exceeded"] } : { keys, limitations: [] };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("catalog_")) { return { keys: [], limitations: ["historical_rule_unavailable"] }; }
    throw error;
  }
}
