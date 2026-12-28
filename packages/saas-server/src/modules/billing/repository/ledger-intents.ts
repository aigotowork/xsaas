/** @aiPurpose Compile semantic Ledger intents; the caller commits all descriptors in one D1 batch. */
import "server-only";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { billingCommerceRequestTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { BillingLedgerIntent } from "./contracts";
import type { BillingStatement } from "./statements";
import { insert, buildBillingEvent } from "./ledger-statements";
import { sourceFundingFence } from "./source-funding";
import { canonical, targetFields, targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { PROMOTION_SOURCE_SCOPE_KEY } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { promotionSourceReceiptValues } from "./source-closure";

export function compileLedgerIntent({ intent, db }: { intent: BillingLedgerIntent; db: DrizzleD1Database }): BillingStatement[] {
  switch (intent.kind) {
    case "sourceRecorded":
      return [insert({ table: "billing_source", row: { sourceRecordId: intent.sourceRecordId, ...targetFields(intent.input.target),
        sourceKey: intent.input.sourceKey, sourceKind: intent.input.sourceKind, sourceId: intent.input.sourceId, parameters: intent.parameters, createdAt: intent.now } })];
    case "sourceFundingFence": {
      const fence = sourceFundingFence(intent.input);
      return fence ? [fence.write] : [];
    }
    case "grantIssued":
      return compileGrantIssued(intent);
    case "grantRevoked":
      return [{ query: 'UPDATE billing_grant SET "revokedAt" = ?, version = version + 1 WHERE "grantId" = ? AND "scopeKey" = ? AND version = ?' + (intent.requireUnrevoked ? ' AND "revokedAt" IS NULL' : ''),
        values: [intent.revokedAt, intent.grantId, targetKey(intent.target), intent.version] }];
    case "balanceLocked":
    case "bucketFunded":
    case "bucketChanged":
    case "ledgerEntry":
      return compileBalanceIntent(intent);
    case "event":
      return [buildBillingEvent(intent.event)];
    case "operationCreated":
    case "operationChanged":
    case "allocationReserved":
    case "allocationSettled":
      return compileOperationIntent(intent);
    case "sourceReversalState":
      return [{ query: 'UPDATE billing_commerce_request SET parameters = ? WHERE "scopeKey" = ? AND "requestKey" = ? AND parameters = ?', values: [intent.parameters, PROMOTION_SOURCE_SCOPE_KEY, intent.requestKey, intent.previous] }];
    case "sourceClosed": {
      const statement = db.insert(billingCommerceRequestTable).values(promotionSourceReceiptValues({ source: { kind: "promotion", rewardId: intent.sourceId }, target: intent.target, phase: "revoke", now: intent.now })).onConflictDoNothing().toSQL();
      return [{ query: statement.sql, values: statement.params as (string | number | null)[] }];
    }
  }
}

function compileBalanceIntent(intent: Extract<BillingLedgerIntent, { kind: "balanceLocked" | "bucketFunded" | "bucketChanged" | "ledgerEntry" }>): BillingStatement[] {
  switch (intent.kind) {
    case "balanceLocked":
      return compileBalanceLock(intent);
    case "bucketFunded":
      return compileBucketFunding(intent);
    case "bucketChanged":
      return compileBucketChange(intent);
    case "ledgerEntry":
      return compileLedgerEntry(intent);
  }
}

function compileGrantIssued(intent: Extract<BillingLedgerIntent, { kind: "grantIssued" }>): BillingStatement[] {
  const g = intent.grant;
  return [insert({ table: "billing_grant", row: { grantId: g.grantId, ...targetFields(g.target), sourceRecordId: g.sourceRecordId,
    sourceKey: g.sourceKey, sourceKind: g.sourceKind, sourceId: g.sourceId, effectId: g.effectId, packageId: g.packageRef.id,
    packageRevision: g.packageRef.revision, kind: g.kind, definitionId: g.definition.id, definitionRevision: g.definition.revision,
    unit: g.unit, amount: g.amount, mode: g.mode, startsAt: g.startsAt, expiresAt: g.expiresAt,
    periodStart: g.period?.start ?? null, periodEnd: g.period?.end ?? null, revokedAt: g.revokedAt, version: g.version, createdAt: g.createdAt } })];
}

function compileOperationIntent(intent: Extract<BillingLedgerIntent, { kind: "operationCreated" | "operationChanged" | "allocationReserved" | "allocationSettled" }>): BillingStatement[] {
  switch (intent.kind) {
    case "operationCreated": {
      const o = intent.operation;
      return [insert({ table: "billing_operation", row: { operationId: o.operationId, ...targetFields(o.target), requestKey: o.requestKey,
        businessOperation: o.businessOperation, meterId: o.meter.id, meterRevision: o.meter.revision,
        actorKind: o.initiatingActor.kind, actorId: o.initiatingActor.id, correlationId: o.correlationId, upperBound: o.upperBound,
        actualUsage: o.actualUsage, charges: canonical(o.charges), settledCharges: canonical(o.settledCharges), state: o.state,
        evidence: o.evidence, version: o.version, createdAt: o.createdAt, updatedAt: o.updatedAt } })];
    }
    case "operationChanged": {
      const v = intent.value;
      return [{ query: 'UPDATE billing_operation SET "upperBound" = ?, "actualUsage" = ?, charges = ?, "settledCharges" = ?, state = ?, evidence = ?, "updatedAt" = ?, version = version + 1 WHERE "operationId" = ? AND "scopeKey" = ? AND version = ?',
        values: [v.upperBound, v.actualUsage, canonical(v.charges), canonical(v.settledCharges), v.state, v.evidence, v.updatedAt, v.operationId, targetKey(v.target), intent.version] }];
    }
    case "allocationReserved":
      return [{ query: 'INSERT INTO billing_allocation ("allocationId", "operationId", "bucketId", amount, consumed) VALUES (?, ?, ?, ?, ?)' + (intent.extend ? ' ON CONFLICT("operationId", "bucketId") DO UPDATE SET amount = amount + excluded.amount' : ''),
        values: [intent.allocationId, intent.operationId, intent.bucketId, intent.amount, intent.consumed] }];
    case "allocationSettled":
      return [{ query: 'UPDATE billing_allocation SET consumed = ? WHERE "operationId" = ? AND "bucketId" = ? AND consumed = 0', values: [intent.consumed, intent.operationId, intent.bucketId] }];
  }
}

function compileBalanceLock(intent: Extract<BillingLedgerIntent, { kind: "balanceLocked" }>): BillingStatement[] {
  return [intent.version === null ? insert({ table: "billing_balance", row: { balanceId: intent.balanceId, ...targetFields(intent.target),
    kind: intent.charge.kind, definitionId: intent.charge.definition.id, unit: intent.charge.unit,
    periodStart: intent.charge.period?.start ?? null, periodEnd: intent.charge.period?.end ?? null, version: 0 } })
    : { query: 'UPDATE billing_balance SET version = version + 1 WHERE "balanceId" = ? AND version = ?', values: [intent.balanceId, intent.version] }];
}

function compileBucketFunding(intent: Extract<BillingLedgerIntent, { kind: "bucketFunded" }>): BillingStatement[] {
  const b = intent.bucket;
  return [insert({ table: "billing_bucket", row: { bucketId: b.bucketId, ...targetFields(b.target), balanceId: b.balanceId,
    grantId: b.grantId, kind: b.kind, definitionId: b.definition.id, definitionRevision: b.definition.revision, unit: b.unit,
    available: b.available, held: b.held, consumed: b.consumed, expired: b.expired, reversed: b.reversed,
    startsAt: b.startsAt, expiresAt: b.expiresAt, periodStart: b.period?.start ?? null, periodEnd: b.period?.end ?? null,
    revoked: b.revoked ? 1 : 0, version: b.version, createdAt: b.createdAt } })];
}

function compileBucketChange(intent: Extract<BillingLedgerIntent, { kind: "bucketChanged" }>): BillingStatement[] {
  const b = intent.bucket;
  const d = intent.delta;
  return [{ query: 'UPDATE billing_bucket SET available = ?, held = ?, consumed = ?, expired = ?, reversed = ?, revoked = ?, version = version + 1 WHERE "bucketId" = ? AND "scopeKey" = ? AND version = ?',
    values: [b.available + (d.available ?? 0), b.held + (d.held ?? 0), b.consumed + (d.consumed ?? 0), b.expired + (d.expired ?? 0), b.reversed + (d.reversed ?? 0),
      (d.revoked ?? b.revoked) ? 1 : 0, b.bucketId, targetKey(intent.input.target), b.version] }];
}

function compileLedgerEntry(intent: Extract<BillingLedgerIntent, { kind: "ledgerEntry" }>): BillingStatement[] {
  const d = intent.delta;
  return [insert({ table: "billing_ledger", row: { entryId: crypto.randomUUID(), ...targetFields(intent.input.target), eventId: intent.eventId,
    bucketId: intent.bucketId, operationId: intent.operationId, availableDelta: d.available ?? 0, heldDelta: d.held ?? 0,
    consumedDelta: d.consumed ?? 0, expiredDelta: d.expired ?? 0, reversedDelta: d.reversed ?? 0, createdAt: intent.now } })];
}
