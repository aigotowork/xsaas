/** @aiPurpose Project native billing history into staff table rows without duplicating domain decisions. */
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { UsageOperation } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { Fulfillment } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import type { AdminBillingHistory } from "./contracts";
import { billingRecordHref } from "./history";

export type { AdminBillingHistory } from "./contracts";
interface AdminBillingHistoryRow {
  id: string;
  values: Array<string | number>;
  record: unknown;
  href?: string;
  status?: UsageOperation["state"] | Fulfillment["status"];
  revocableGrant?: { grantId: string; target: BillingTarget };
}
interface AdminBillingTable {
  columns: Array<
    | "reference"
    | "kind"
    | "source"
    | "startsAt"
    | "expiresAt"
    | "wallet"
    | "available"
    | "recordedAvailable"
    | "held"
    | "consumed"
    | "status"
    | "upperBound"
    | "actualUsage"
    | "amount"
    | "time"
    | "package"
    | "eventType"
    | "actor"
    | "reason"
  >;
  rows: AdminBillingHistoryRow[];
}

/** @aiPurpose Produce compact records with explicit source/version/balance facts. @aiUsage Staff history table only. */
export function billingHistoryRows({
  history,
  workspaceId,
}: {
  history: AdminBillingHistory;
  workspaceId: string;
}): AdminBillingTable {
  switch (history.view) {
    case "grants":
      return {
        columns: ["reference", "kind", "source", "startsAt", "expiresAt"],
        rows: history.items.map((item) => ({
          id: item.grantId,
          values: [
            ref(item.definition),
            item.kind,
            `${item.sourceKind} / ${item.sourceId}`,
            date(item.startsAt),
            date(item.expiresAt),
          ],
          record: item,
          revocableGrant:
            item.revokedAt === null
              ? { grantId: item.grantId, target: item.target }
              : undefined,
        })),
      };
    case "balances":
      return {
        columns: ["wallet", "available", "held", "consumed", "expiresAt"],
        rows: history.items.map((item) => ({
          id: JSON.stringify([item.kind, item.definition, item.period]),
          values: [
            `${ref(item.definition)} (${item.unit})`,
            item.available,
            item.held,
            item.consumed,
            date(item.nextExpiry),
          ],
          record: item,
        })),
      };
    case "buckets":
      return {
        columns: [
          "wallet",
          "recordedAvailable",
          "held",
          "consumed",
          "expiresAt",
        ],
        rows: history.items.map((item) => ({
          id: item.bucketId,
          values: [
            `${ref(item.definition)} (${item.unit})`,
            item.available,
            item.held,
            item.consumed,
            date(item.expiresAt),
          ],
          record: item,
        })),
      };
    case "operations":
      return {
        columns: ["reference", "status", "upperBound", "actualUsage", "time"],
        rows: history.items.map((item) => ({
          id: item.operationId,
          values: [
            ref(item.meter),
            item.state,
            item.upperBound,
            item.actualUsage ?? "—",
            date(item.createdAt),
          ],
          record: item,
          status: item.state,
          href: billingRecordHref({
            workspaceId,
            kind: "operations",
            id: item.operationId,
            resource: item.target.resource,
          }),
        })),
      };
    case "fulfillments":
      return {
        columns: ["package", "status", "source", "startsAt"],
        rows: history.items.map((item) => ({
          id: item.id,
          values: [
            ref(item.effect.packageRef),
            item.status,
            item.sourceId,
            date(item.effect.startsAt),
          ],
          record: item,
          status: item.status,
          href: billingRecordHref({
            workspaceId,
            kind: "fulfillments",
            id: item.id,
          }),
        })),
      };
    case "ledger":
      return {
        columns: ["available", "held", "consumed", "time"],
        rows: history.items.map((item) => ({
          id: item.entryId,
          values: [
            item.availableDelta,
            item.heldDelta,
            item.consumedDelta,
            date(item.createdAt),
          ],
          record: item,
        })),
      };
    case "events":
      return {
        columns: ["eventType", "actor", "reason", "time"],
        rows: history.items.map((item) => ({
          id: item.eventId,
          values: [
            item.type,
            `${item.actor.kind} / ${item.actor.id}`,
            item.reason,
            date(item.createdAt),
          ],
          record: item,
          href: item.operationId
            ? billingRecordHref({
                workspaceId,
                kind: "operations",
                id: item.operationId,
                resource: item.target.resource,
              })
            : undefined,
        })),
      };
  }
}

function ref(value: { id: string; revision: number }): string {
  return `${value.id}@${value.revision}`;
}

function date(value: number | null): string {
  return value === null ? "—" : new Date(value).toISOString();
}
