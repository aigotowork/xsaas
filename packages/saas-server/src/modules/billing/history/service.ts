/** @aiPurpose Authorize customer billing reads and project only safe domain facts. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { BillingAccess } from "../ports";
import type { BillingTarget } from "../catalog/contracts";
import { getSummaryWithSources } from "../entitlements/service";
import { createBillingLedger } from "../ledger/index";
import type { CommerceRuntime } from "../commerce/runtime";
import { listPurchases } from "../commerce/service";
import { listFulfillments } from "../fulfillment/service";
import { PROMOTION_SYSTEM_ACTOR_ID } from "../fulfillment/contracts";
import type { BillingHistoryInput, BillingOperationLookup, BillingTimelinePage, BillingUsagePage, BillingWorkspaceSummary } from "./contracts";
import { toBillingUsageRecord } from "./contracts";

const USER_EVENT_TYPES = new Set([
  "credits.granted", "credits.adjusted", "credits.reversed", "credits.expired",
  "grant.issued", "grant.revoked", "usage.reserved", "usage.extended", "usage.started",
  "usage.reconciliation_required", "usage.committed", "usage.released",
]);

interface ReadOptions {
  access: BillingAccess;
  runtime: CommerceRuntime;
}

/** @aiPurpose Read effective rights and exact spendable balances for an authorized workspace. @aiUsage Collection configuration never hides local assets; enabled reports collection availability. */
export async function getBillingSummary({ target, access, enabled, runtime }: { target: BillingTarget; enabled: boolean } & ReadOptions): Promise<BillingWorkspaceSummary> {
  const authorized = await access.authorize({ target, intent: "read" });
  const ledger = createBillingLedger({ repo: runtime.repo.ledger, now: () => runtime.now });
  const now = runtime.now;
  const { summary, persistedSources } = await getSummaryWithSources({ target: authorized.target, now, runtime });
  const sourceKinds = new Map(persistedSources.map((grant) => [grant.grantId, grant.sourceKind]));
  const balances = await ledger.getBalanceSummary({ target: authorized.target, now });
  return {
    enabled,
    target: authorized.target,
    entitlements: summary.entitlements,
    grants: summary.grants.map((grant) => ({
      id: grant.id, packageRef: grant.packageRef, entitlementRef: grant.entitlementRef,
      kind: grant.kind, amount: grant.amount, startsAt: grant.startsAt,
      expiresAt: grant.expiresAt, status: grant.status, sourceKind: sourceKinds.get(grant.id) ?? "legacy",
    })),
    balances,
  };
}

/** @aiPurpose List one customer row per real usage operation. @aiUsage Pass cursor/filters from the validated history schema; ledger binds cursor scope. */
export async function listBillingUsage({ access, runtime, ...input }: BillingHistoryInput & ReadOptions): Promise<BillingUsagePage> {
  const { target } = await access.authorize({ target: input.target, intent: "read" });
  const page = await readHistoryPage(() => createBillingLedger({ repo: runtime.repo.ledger, now: () => runtime.now }).listOperations({ ...input, target }));
  return { ...page, items: page.items.map(toBillingUsageRecord) };
}

/** @aiPurpose Recover the customer-visible status without disclosing execution evidence. @aiUsage Requires an exact authorized target and operation identity. */
export async function getBillingOperation({ access, runtime, ...input }: BillingOperationLookup & ReadOptions) {
  const { target } = await access.authorize({ target: input.target, intent: "read" });
  const operation = await createBillingLedger({ repo: runtime.repo.ledger, now: () => runtime.now }).getOperation({ ...input, target });
  return operation ? toBillingUsageRecord(operation) : null;
}

/** @aiPurpose Read an ordered safe billing timeline without actor, reason or provider secrets. @aiUsage Unknown internal event kinds remain private; nextCursor still advances over the underlying stream. */
export async function listBillingEvents({ access, runtime, ...input }: BillingHistoryInput & ReadOptions): Promise<BillingTimelinePage> {
  const { target } = await access.authorize({ target: input.target, intent: "read" });
  if (input.type && !USER_EVENT_TYPES.has(input.type)) {
    throw new ActionError("BAD_REQUEST", { key: "Client.BillingPlatform.errorInvalidFilters" });
  }
  const page = await readHistoryPage(() => createBillingLedger({ repo: runtime.repo.ledger, now: () => runtime.now }).listEvents({ ...input, target }));
  return {
    ...page,
    items: page.items.flatMap((event) => {
      const change = event.change;
      if (!USER_EVENT_TYPES.has(event.type) || (change.kind !== "usage" && change.kind !== "grant" && change.kind !== "balance")) {
        return [];
      }
      return [{ eventId: event.eventId, type: event.type, operationId: event.operationId,
        grantId: event.grantId, sourceKind: event.actor.kind === "system" && event.actor.id === PROMOTION_SYSTEM_ACTOR_ID ? "promotion" as const : null,
        change, occurredAt: event.occurredAt, createdAt: event.createdAt }];
    }),
  };
}

/** @aiPurpose Read safe purchase and pending grant states for the same authorized target. @aiUsage Separate cursors preserve each stream's native order and scope. */
export async function listBillingPurchases({ target, limit, cursor, access, runtime }: {
  target: BillingTarget; limit?: number; cursor?: string;
} & ReadOptions) {
  const authorized = await access.authorize({ target, intent: "read" });
  return readHistoryPage(() => listPurchases({ target: authorized.target, limit, cursor, runtime }));
}

/** @aiPurpose Expose grant processing states without staff attempt errors or payloads. @aiUsage Each effect keeps its original source identity and fixed package revision. */
export async function listBillingFulfillments({ target, limit, cursor, access, runtime }: {
  target: BillingTarget; limit?: number; cursor?: string;
} & ReadOptions) {
  const authorized = await access.authorize({ target, intent: "read" });
  const page = await readHistoryPage(() => listFulfillments({ target: authorized.target, limit, cursor, runtime }));
  return {
    ...page,
    items: page.items.map((item) => ({
      id: item.id, status: item.status, packageRef: item.effect.packageRef,
      startsAt: item.effect.startsAt, expiresAt: item.effect.expiresAt,
      sourceKind: item.effect.sourceKind === "admin" ? "manual" as const : item.effect.sourceKind,
    })),
  };
}

async function readHistoryPage<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof SyntaxError || (error instanceof Error && error.message === "invalid_billing_cursor")
      || (error instanceof ActionError && error.message === "cursor_scope_mismatch")) {
      throw new ActionError("BAD_REQUEST", { key: "Client.BillingPlatform.errorInvalidFilters" });
    }
    throw error;
  }
}
