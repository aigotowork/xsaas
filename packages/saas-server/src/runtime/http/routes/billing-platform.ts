/** @aiPurpose Authorized billing read and checkout routes shared with generated MCP tools. */
import "server-only";
import { implement } from "@orpc/server";
import { billingPlatformContract } from "@xsaas/saas-server/contracts/public/billing-platform.ts";
import { promotionOrderFactsResponse } from "@xsaas/saas-server/runtime/http/routes/promotion/promotion-order-response.ts";
import type { BillingCustomer } from "@xsaas/saas-server/modules/billing/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { TeamOperationContext } from "@xsaas/saas-server/modules/teams/index.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { BillingUsageRecord } from "@xsaas/saas-server/modules/billing/history/contracts.ts";
import type { BalanceCharge } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { billingCheckoutResponseSchema, billingFulfillmentPageSchema, billingHistoryQuerySchema, billingPageQuerySchema, billingOperationResponseSchema, billingPurchasePageSchema, billingSummarySchema, billingTimelinePageSchema, billingUsagePageSchema } from "@xsaas/saas-server/modules/api/schemas/billing-platform.schema.ts";
const billingPlatformImplementation = implement(billingPlatformContract).$context<{ operation: OperationContext; billing: BillingCustomer; getTeamAnalyticsAttribution: TeamOperationContext["getTeamAnalyticsAttribution"] }>().use(operationMiddleware);
export const billingPlatformRouter = billingPlatformImplementation.router({
  getBillingEntitlements: billingPlatformImplementation.getBillingEntitlements.handler(async ({ input: request, context }) => {
    const summary = await context.billing.entitlements.getSummary({ target: targetFromQuery({ teamId: request.params.teamId, query: request.query }) });
    const response: z.output<typeof billingSummarySchema> = {
      ...summary,
      grants: summary.grants.map((grant) => ({ ...grant, startsAt: iso(grant.startsAt), expiresAt: nullableIso(grant.expiresAt) })),
      balances: summary.balances.map((balance) => ({ ...balance, nextExpiry: nullableIso(balance.nextExpiry),
        period: balance.period ? { start: iso(balance.period.start), end: iso(balance.period.end) } : undefined })),
    };
    return response;
  }),
  listBillingUsage: billingPlatformImplementation.listBillingUsage.handler(async ({ input: request, context }) => {
    const page = await context.billing.history.listUsage(historyInput({ teamId: request.params.teamId, query: request.query }));
    const response: z.output<typeof billingUsagePageSchema> = { ...page, items: page.items.map(usageResponse) };
    return response;
  }),
  getBillingUsageOperation: billingPlatformImplementation.getBillingUsageOperation.handler(async ({ input: request, context }) => {
    const params = request.params;
    const operation = await context.billing.history.getOperation({ target: targetFromQuery({ teamId: params.teamId, query: request.query }), operationId: params.operationId });
    const response: z.output<typeof billingOperationResponseSchema> = operation ? usageResponse(operation) : null;
    return response;
  }),
  listBillingEvents: billingPlatformImplementation.listBillingEvents.handler(async ({ input: request, context }) => {
    const page = await context.billing.history.listEvents(historyInput({ teamId: request.params.teamId, query: request.query }));
    const response: z.output<typeof billingTimelinePageSchema> = { ...page, items: page.items.map((event) => ({ ...event, occurredAt: iso(event.occurredAt), createdAt: iso(event.createdAt), change: event.change.kind === "usage" ? { ...event.change, charges: event.change.charges.map(chargeResponse) } : event.change })) };
    return response;
  }),
  listBillingPurchases: billingPlatformImplementation.listBillingPurchases.handler(async ({ input: request, context }) => {
    const page = await context.billing.history.listPurchases(pageInput({ teamId: request.params.teamId, query: request.query }));
    const response: z.output<typeof billingPurchasePageSchema> = { ...page, items: page.items.map((purchase) => ({ ...purchase, createdAt: iso(purchase.createdAt), orderFacts: purchase.orderFacts ? promotionOrderFactsResponse(purchase.orderFacts) : null })) };
    return response;
  }),
  listBillingFulfillments: billingPlatformImplementation.listBillingFulfillments.handler(async ({ input: request, context }) => {
    const page = await context.billing.history.listFulfillments(pageInput({ teamId: request.params.teamId, query: request.query }));
    const response: z.output<typeof billingFulfillmentPageSchema> = { ...page, items: page.items.map((item) => ({ ...item, startsAt: iso(item.startsAt), expiresAt: nullableIso(item.expiresAt) })) };
    return response;
  }),
  startBillingCheckout: billingPlatformImplementation.startBillingCheckout.handler(async ({ input: request, context }) => {
    const body = request.body;
    const analytics = await context.getTeamAnalyticsAttribution();
    const response: z.output<typeof billingCheckoutResponseSchema> = await context.billing.commerce.startCheckout({
      ...body, target: { workspaceId: request.params.teamId, resource: body.resource },
      ...(analytics.sourceSurface === "web" ? { analyticsContextId: analytics.contextId } : {}),
    });
    return response;
  })
});
function targetFromQuery({ teamId, query }: {
  teamId: string;
  query: {
    resourceKind?: string;
    resourceId?: string;
  };
}): BillingTarget {
  return { workspaceId: teamId, ...(query.resourceKind && query.resourceId ? { resource: { kind: query.resourceKind, id: query.resourceId } } : {}) };
}
function historyInput({ teamId, query }: {
  teamId: string;
  query: z.output<typeof billingHistoryQuerySchema> & {
    type?: string;
  };
}) {
  return {
    target: targetFromQuery({ teamId, query }), limit: query.limit, cursor: query.cursor,
    state: query.state, type: query.type, operationId: query.operationId,
    from: query.from ? Date.parse(query.from) : undefined,
    until: query.until ? Date.parse(query.until) : undefined,
  };
}
function pageInput({ teamId, query }: {
  teamId: string;
  query: z.output<typeof billingPageQuerySchema>;
}) {
  return { target: targetFromQuery({ teamId, query }), limit: query.limit, cursor: query.cursor };
}
function usageResponse(operation: BillingUsageRecord): NonNullable<z.output<typeof billingOperationResponseSchema>> {
  return { ...operation, charges: operation.charges.map(chargeResponse), settledCharges: operation.settledCharges.map(chargeResponse), createdAt: iso(operation.createdAt), updatedAt: iso(operation.updatedAt) };
}
function chargeResponse(charge: BalanceCharge) {
  return { ...charge, period: charge.period ? { start: iso(charge.period.start), end: iso(charge.period.end) } : undefined };
}
function iso(time: number): string {
  return new Date(time).toISOString();
}
function nullableIso(time: number | null): string | null {
  return time === null ? null : iso(time);
}
