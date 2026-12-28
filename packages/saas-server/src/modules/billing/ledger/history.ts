/** @aiPurpose Exact-target history pagination, operation recovery and effective balance summaries. */
import "server-only";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { BalanceCharge, BalanceSummary, BillingPage, PageInput, UsageOperation } from "./contracts";
import { bucketFromRow, isSpendable, operationFromRow, quotaLimit, type BucketRow } from "./allocation";
import { canonical, requireInteger } from "./values";
import type { LedgerContext as LedgerStore } from "./execution";
import type { BillingHistoryItems } from "../model/index";

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

export function createHistoryMethods(store: LedgerStore) {
  async function getOperation(input: { target: BillingTarget; operationId?: string; requestKey?: string }): Promise<UsageOperation | null> {
    if ((input.operationId === undefined) === (input.requestKey === undefined)) {
      throw new Error("billing_operation_selector_required");
    }
    const row = await store.repo.readOperation(input);
    return row ? operationFromRow(row) : null;
  }

  function listOperations(input: PageInput) { return page({ input, kind: "operations" }); }
  function listGrants(input: PageInput) { return page({ input, kind: "grants" }); }
  function listBuckets(input: PageInput) { return page({ input, kind: "buckets" }); }
  function listEvents(input: PageInput) { return page({ input, kind: "events" }); }
  function listLedger(input: PageInput) { return page({ input, kind: "ledger" }); }

  async function page<K extends keyof BillingHistoryItems>({ input, kind }: { input: PageInput; kind: K }): Promise<BillingPage<BillingHistoryItems[K]>> {
    const limit = input.limit ?? DEFAULT_PAGE_SIZE;
    requireInteger({ value: limit, minimum: 1 });
    if (limit > MAX_PAGE_SIZE) {
      throw new Error("billing_page_limit_exceeded");
    }
    // Preserve the durable cursor namespace when upgrading existing callers.
    const table = { operations: "billing_operation", grants: "billing_grant", buckets: "billing_bucket", events: "billing_event", ledger: "billing_ledger" }[kind];
    const binding = canonical({ ...input, cursor: undefined, limit: undefined, table });
    const after: unknown = input.cursor ? JSON.parse(input.cursor) : null;
    if (after !== null && (!isCursor(after) || after.binding !== binding)) {
      throw new Error("invalid_billing_cursor");
    }
    if (input.from !== undefined) { requireInteger({ value: input.from }); }
    if (input.until !== undefined) { requireInteger({ value: input.until }); }
    const rows = await store.repo.readHistory({ kind, filter: input, after, limit: limit + 1 });
    const selected = rows.slice(0, limit);
    const last = selected.at(-1);
    return { items: selected.map((row) => row.item), nextCursor: rows.length > limit && last ? canonical({ binding, position: last.position, id: last.id }) : null };
  }

  async function getBalanceSummary({ target, now = store.now() }: { target: BillingTarget; now?: number }): Promise<BalanceSummary[]> {
    requireInteger({ value: now });
    const { buckets, grants } = await store.repo.readBalanceFacts({ target });
    const groups = new Map<string, BalanceGroup>();
    for (const bucket of buckets) {
      if (bucket.period !== undefined && (bucket.period.start > now || bucket.period.end <= now)) {
        // Closed windows with a durable hold remain visible for reconciliation.
        if (bucket.held === 0) {
          continue;
        }
      }
      addBalanceBucket({ bucket, groups, now });
    }
    for (const group of groups.values()) {
      if (group.charge.kind === "period_quota") {
        group.summary.available = Math.min(group.summary.available,
          Math.max(0, quotaLimit({ charge: group.charge, grants, now }) - group.summary.held - group.summary.consumed));
      }
      for (const value of [group.summary.available, group.summary.held, group.summary.consumed]) {
        requireInteger({ value });
      }
    }
    return [...groups.values()].map((group) => group.summary);
  }

  return { getOperation, listOperations, listEvents, listLedger, listGrants, listBuckets, getBalanceSummary };
}

function isCursor(value: unknown): value is { binding: string; position: number; id: string } {
  return value !== null && typeof value === "object" && "binding" in value && typeof value.binding === "string"
    && "position" in value && Number.isSafeInteger(value.position) && "id" in value && typeof value.id === "string";
}

function addBalanceBucket({ bucket, groups, now }: { bucket: BucketRow; groups: Map<string, BalanceGroup>; now: number }): void {
  const record = bucketFromRow(bucket);
  let group = groups.get(bucket.balanceId);
  if (!group) {
    const charge = { kind: record.kind, definition: record.definition, unit: record.unit, amount: 0,
      ...(record.period ? { period: record.period } : {}) };
    group = { charge, summary: { ...charge, available: 0, held: 0, consumed: 0, nextExpiry: null } };
    groups.set(bucket.balanceId, group);
  }
  group.summary.definition.revision = Math.max(group.summary.definition.revision, bucket.definition.revision);
  group.summary.held += bucket.held;
  group.summary.consumed += bucket.consumed;
  if (isSpendable({ bucket, now })) {
    group.summary.available += bucket.available;
    if (bucket.available > 0 && bucket.expiresAt !== null) {
      group.summary.nextExpiry = Math.min(group.summary.nextExpiry ?? Number.MAX_SAFE_INTEGER, bucket.expiresAt);
    }
  }
}

interface BalanceGroup { summary: BalanceSummary; charge: BalanceCharge }
