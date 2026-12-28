import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { sameRef, getProductReadiness } from "./bindings";
import { canonical } from "../ledger/index";
import { targetColumns, type CommerceRuntime } from "./runtime";
import type { BillingTarget, DefinitionRef, ProductDefinition } from "../catalog/contracts";
import type { CatalogRegistry } from "../catalog/registry";
import type { PurchaseSnapshot } from "../model/index";
import type { CheckoutResult, PaymentBinding, ProviderScope, PurchaseSummary, StartCheckoutInput } from "./contracts";
import { toPurchase } from "./purchase";
import { linkOriginalCheckout } from "./links";
import { emptyFulfillmentCounts, summarizePurchaseFulfillment } from "./fulfillment-summary";
import { readPurchaseOrderFacts } from "./orders/runtime";
import type { CheckoutDiscountAdmission, CheckoutDiscountService } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";

export async function startCheckout(input: StartCheckoutInput & { analyticsContextId?: string | null; runtime: CommerceRuntime }): Promise<CheckoutResult> {
  const context = input.runtime;
  const { runtime: __runtime, analyticsContextId, ...parameters } = input;
  const existing = await context.repo.checkout.readByRequest({ target: input.target, requestKey: input.requestKey });
  if (existing) {
    assertPurchaseRequest({ row: existing, parameters });
  }
  const discounts = context.checkout.discounts;
  const admissionRequest = { target: input.target, requestKey: `native:${input.requestKey}`, requestPayload: canonical(parameters) };
  const admitted = await discounts.getAdmission(admissionRequest);
  if (existing?.checkoutSessionId) {
    return linkedCheckoutResult({ row: existing, admission: admitted, runtime: input.runtime });
  }
  const { admission, provider, binding } = await prepareCheckoutAdmission({ context, input, existing, discounts, admitted, admissionRequest });
  let createdPurchaseId: string | undefined;
  if (!existing) {
    createdPurchaseId = await context.repo.checkout.createPurchase({ command: parameters, binding, discountSnapshot: admission?.snapshot ?? null,
      scope: provider.scope, customerId: admission?.checkoutContext?.customerId ?? null, now: context.now });
  }
  const row = assertPurchaseRequest({ parameters, row: await context.repo.checkout.readByRequest({ target: input.target, requestKey: input.requestKey }) });
  const purchase = toPurchase(row);
  if (row.checkoutSessionId) {
    return linkedCheckoutResult({ row, admission, runtime: input.runtime });
  }
  if (createdPurchaseId === purchase.id && analyticsContextId !== undefined) {
    await context.checkout.bindAnalytics({ purchaseId: purchase.id, contextId: analyticsContextId });
  }
  const checkout = await provider.createCheckout({ purchase, returnUrl: input.returnUrl, idempotencyKey: `billing-purchase:${purchase.id}` });
  const linked = await linkOriginalCheckout({ purchase: row, admission, link: { ...checkout, url: checkout.url }, runtime: input.runtime });
  const linkedPurchase = toPurchase(linked);
  const result: CheckoutResult = { purchase: linkedPurchase, payment: linkedPurchase.status, url: linkedPurchase.checkoutUrl };
  if (analyticsContextId !== undefined) {
    await context.checkout.recordAnalytics({ purchase: linkedPurchase, occurredAt: context.now }).catch(() => {
      console.error("Commerce checkout analytics failed");
    });
  }
  return result;
}

async function prepareCheckoutAdmission({ context, input, existing, discounts, admitted, admissionRequest }: {
  context: CommerceRuntime;
  input: StartCheckoutInput;
  existing: PurchaseSnapshot | null;
  discounts: CheckoutDiscountService;
  admitted: CheckoutDiscountAdmission | null;
  admissionRequest: Pick<CheckoutDiscountAdmission, "requestKey" | "requestPayload">;
}) {
  if (!existing && !admitted) {
    const feature = await context.checkout.availability();
    if (!(context.checkout.injectedProvider ? feature.requested : feature.enabled)) {
      throw new ActionError("billing_product_not_for_sale", "checkout_disabled");
    }
  }
  const product = existing || admitted ? null : context.registry.getProduct(input.productRef);
  if (product) {
    assertCheckoutAdmission({ input, product, registry: context.registry, replay: Boolean(admitted) });
  }
  const provider = await context.checkout.createProvider();
  const binding = checkoutAdmissionBinding({ context, admitted, existing, product, scope: provider.scope });
  const customerId = admitted?.checkoutContext?.customerId ?? (!existing && !context.checkout.injectedProvider
    ? await context.checkout.ensureCustomer({ workspaceId: input.target.workspaceId }) : undefined);
  const admission = admitted ?? (existing ? null : await discounts.admit({
    context: { target: input.target, actorId: input.actorId, ...await context.checkout.resolveActor({ actorId: input.actorId }),
      scope: provider.scope, productRef: input.productRef, productId: binding.productId,
      priceId: binding.priceId, price: binding.verifiedPrice, quantity: input.quantity, customerId, selection: input.discount },
    requestKey: admissionRequest.requestKey, requestPayload: admissionRequest.requestPayload,
  }));
  return { admission, provider, binding };
}

function assertCheckoutAdmission({ input, product, registry, replay }: { input: StartCheckoutInput; product: ProductDefinition; registry: CatalogRegistry; replay: boolean }): void {
  if (!replay && !registry.document.sales.some((sale) => sameRef({ first: sale.product, second: product }))) {
    throw new ActionError("billing_product_not_for_sale", "product_not_for_sale");
  }
  if (!Number.isSafeInteger(input.quantity) || input.quantity < 1 || input.quantity > product.maximumQuantity || !input.actorId || !input.requestKey) {
    throw new ActionError("billing_invalid_quantity", "invalid_quantity");
  }
}

function assertPurchaseRequest({ row, parameters }: { row: PurchaseSnapshot | null; parameters: StartCheckoutInput }) {
  if (!row || canonical(JSON.parse(row.requestPayload)) !== canonical(parameters)) {
    throw new ActionError("billing_request_conflict", "request_conflict");
  }
  return row;
}

export async function getReadiness({ productRef, runtime }: { productRef: DefinitionRef; runtime: CommerceRuntime }) {
  const context = runtime;
  const product = context.registry.getProduct(productRef);
  const config = context.checkout.configuredScope;
  if (!(await context.checkout.availability()).enabled) {
    return { status: "blocked" as const, code: "product_not_for_sale" as const };
  }
  const configured = context.bindings.filter((binding) => binding.mode === config.mode && (!config.accountId || binding.accountId === config.accountId));
  const scopes = new Set(configured.map((binding) => JSON.stringify([binding.accountId, binding.mode])));
  if (!context.checkout.injectedProvider && (scopes.size > 1 || !config.scopeValid)) {
    return { status: "blocked" as const, code: "binding_conflict" as const };
  }
  const scope = context.checkout.injectedProvider ? (await context.checkout.createProvider()).scope : configured[0];
  if (!scope) {
    return { status: "unbound" as const, code: "binding_missing" as const };
  }
  return getProductReadiness({ bindings: context.bindings, scope, product });
}

export async function listPurchases({ target, limit = 50, cursor, runtime }: {
  target: BillingTarget; limit?: number; cursor?: string; runtime: CommerceRuntime;
}): Promise<{ items: PurchaseSummary[]; nextCursor: string | null }> {
  const pageSize = Math.min(100, Math.max(1, limit));
  const scope = targetColumns(target).scopeKey;
  const after: { scope: string; time: number; id: string } | null = cursor ? JSON.parse(cursor) : null;
  if (after && after.scope !== scope) {
    throw new ActionError("billing_request_conflict", "cursor_scope_mismatch");
  }
  const rows = await runtime.repo.checkout.listPurchases({ target, after, limit: pageSize + 1 });
  const ids = rows.slice(0, pageSize).map((row) => row.id);
  const [paymentFacts, deliveries, orderFacts] = await Promise.all([
    runtime.repo.checkout.listPurchaseFacts({ purchaseIds: ids }),
    runtime.repo.checkout.listDeliveries({ purchaseIds: ids }),
    readPurchaseOrderFacts({ purchases: rows.slice(0, pageSize).map(toPurchase), runtime }),
  ]);
  const items = rows.slice(0, pageSize).map((row): PurchaseSummary => {
    const purchase = toPurchase(row);
    const receipts = paymentFacts.filter((fact) => fact.purchaseId === row.id);
    const effects = deliveries.filter((effect) => effect.sourceId === row.id);
    const order = orderFacts.get(purchase.id);
    if (!order) {
      throw new ActionError("billing_provider_unavailable", "order_projection_missing");
    }
    const reviewRequired = receipts.some((receipt) => receipt.fact.reversal?.requiresReview) || order.completeness === "review";
    const counts = emptyFulfillmentCounts();
    for (const effect of effects) {
      if (Object.hasOwn(counts, effect.status)) {
        counts[effect.status as keyof typeof counts] += 1;
      }
    }
    return { id: purchase.id, target: purchase.target, productRef: purchase.productRef, quantity: purchase.quantity, createdAt: purchase.createdAt, status: purchase.status,
      orderFacts: order, reviewRequired, fulfillmentStatus: summarizePurchaseFulfillment({ counts, reviewRequired,
        paymentProcessingPending: receipts.some((receipt) => receipt.processedAt === null && receipt.fact.status === "paid") }) };
  });
  const last = items.at(-1);
  return { items, nextCursor: rows.length > pageSize && last ? JSON.stringify({ scope, time: last.createdAt, id: last.id }) : null };
}


async function linkedCheckoutResult({ row, admission, runtime }: {
  row: PurchaseSnapshot; admission: CheckoutDiscountAdmission | null; runtime: CommerceRuntime;
}): Promise<CheckoutResult> {
  // Saved-session replay repairs the original association without current sales or provider creation.
  const linked = admission && admission.providerObjectId !== row.checkoutSessionId ? await linkOriginalCheckout({
    purchase: row, admission, link: { sessionId: row.checkoutSessionId!, url: row.checkoutUrl,
      customerId: row.customerId, subscriptionId: row.subscriptionId, subscriptionItemId: row.subscriptionItemId }, runtime,
  }) : row;
  const purchase = toPurchase(linked);
  return { purchase, payment: purchase.status, url: purchase.checkoutUrl };
}

function checkoutAdmissionBinding({ context, admitted, existing, product, scope }: {
  context: CommerceRuntime; admitted: CheckoutDiscountAdmission | null; existing: PurchaseSnapshot | null;
  product: ProductDefinition | null; scope: ProviderScope;
}): PaymentBinding {
  const saved = admitted?.checkoutContext;
  const savedBinding: PaymentBinding | null = saved ? { ...saved.scope, productRef: saved.productRef,
    productId: saved.productId, priceId: saved.priceId, verifiedPrice: saved.price } : null;
  if (admitted && !existing && !savedBinding) {
    throw new ActionError("billing_provider_unavailable", "checkout_admission_requires_reconciliation");
  }
  const readiness = existing || savedBinding ? { status: "ready" as const, binding: existing?.binding ?? savedBinding! }
    : getProductReadiness({ bindings: context.bindings, scope, product: product! });
  if (readiness.status !== "ready") {
    throw new ActionError(`billing_${readiness.code}`, readiness.code);
  }
  if (readiness.binding.accountId !== scope.accountId || readiness.binding.mode !== scope.mode) {
    throw new ActionError("billing_binding_conflict", "checkout_admission_scope_changed");
  }
  return readiness.binding;
}
