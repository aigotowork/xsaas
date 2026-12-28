/** @aiPurpose Map D1 Ledger representation to canonical pure snapshots. */
import type { billingBucketTable, billingGrantTable, billingOperationTable, billingEventTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { GrantSnapshot, BucketSnapshot, OperationSnapshot } from "@xsaas/saas-server/modules/billing/model/index.ts";
import type { BalanceCharge, BillingEvent } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { targetFromRow } from "@xsaas/saas-server/modules/billing/ledger/values.ts";

export function grantSnapshot(row: typeof billingGrantTable.$inferSelect): GrantSnapshot {
  return { grantId: row.grantId, target: targetFromRow(row), effectId: row.effectId, sourceRecordId: row.sourceRecordId,
    packageRef: { id: row.packageId, revision: row.packageRevision }, kind: row.kind as GrantSnapshot["kind"],
    definition: { id: row.definitionId, revision: row.definitionRevision }, unit: row.unit, amount: row.amount,
    mode: row.mode as GrantSnapshot["mode"], startsAt: row.startsAt, expiresAt: row.expiresAt,
    ...(row.periodStart !== null && row.periodEnd !== null ? { period: { start: row.periodStart, end: row.periodEnd } } : {}),
    sourceKey: row.sourceKey, sourceKind: row.sourceKind as GrantSnapshot["sourceKind"], sourceId: row.sourceId,
    revokedAt: row.revokedAt, version: row.version, createdAt: row.createdAt };
}
export function bucketSnapshot(row: typeof billingBucketTable.$inferSelect): BucketSnapshot {
  return { bucketId: row.bucketId, grantId: row.grantId, target: targetFromRow(row), balanceId: row.balanceId,
    kind: row.kind as BucketSnapshot["kind"], definition: { id: row.definitionId, revision: row.definitionRevision }, unit: row.unit,
    available: row.available, held: row.held, consumed: row.consumed, expired: row.expired, reversed: row.reversed,
    startsAt: row.startsAt, expiresAt: row.expiresAt, revoked: row.revoked !== 0,
    ...(row.periodStart !== null && row.periodEnd !== null ? { period: { start: row.periodStart, end: row.periodEnd } } : {}),
    version: row.version, createdAt: row.createdAt };
}
type RawOperation = Omit<typeof billingOperationTable.$inferSelect, "charges" | "settledCharges"> & { charges: string | BalanceCharge[]; settledCharges: string | BalanceCharge[] };
export function operationSnapshot(row: RawOperation): OperationSnapshot {
  return { operationId: row.operationId, target: targetFromRow(row), requestKey: row.requestKey,
    businessOperation: row.businessOperation, initiatingActor: { kind: row.actorKind as OperationSnapshot["initiatingActor"]["kind"], id: row.actorId },
    correlationId: row.correlationId, meter: { id: row.meterId, revision: row.meterRevision }, upperBound: row.upperBound, actualUsage: row.actualUsage,
    charges: typeof row.charges === "string" ? JSON.parse(row.charges) as BalanceCharge[] : row.charges,
    settledCharges: typeof row.settledCharges === "string" ? JSON.parse(row.settledCharges) as BalanceCharge[] : row.settledCharges,
    state: row.state as OperationSnapshot["state"], evidence: row.evidence, createdAt: row.createdAt, updatedAt: row.updatedAt, version: row.version };
}
export function eventProjection(row: Omit<typeof billingEventTable.$inferSelect, "change"> & { change: string }): BillingEvent {
  return { schemaVersion: 1, sequence: row.sequence, eventId: row.eventId, target: targetFromRow(row), requestKey: row.requestKey,
    type: row.type, operationId: row.operationId, grantId: row.grantId, actor: { kind: row.actorKind as BillingEvent["actor"]["kind"], id: row.actorId },
    reason: row.reason, correlationId: row.correlationId, sourceKey: row.sourceKey, sourceId: row.sourceId,
    packageRef: row.packageId !== null && row.packageRevision !== null ? { id: row.packageId, revision: row.packageRevision } : null,
    meter: row.meterId !== null && row.meterRevision !== null ? { id: row.meterId, revision: row.meterRevision } : null,
    fulfillmentId: row.fulfillmentId, change: JSON.parse(row.change) as BillingEvent["change"], occurredAt: row.occurredAt, createdAt: row.createdAt };
}

export function grantRecord(row: typeof billingGrantTable.$inferSelect) {
  const { version: __version, createdAt: __created, sourceRecordId: __source, ...record } = grantSnapshot(row);
  return record;
}
export function bucketRecord(row: typeof billingBucketTable.$inferSelect) {
  const { target: __target, balanceId: __balance, version: __version, createdAt: __created, ...record } = bucketSnapshot(row);
  return record;
}
export function operationRecord(row: RawOperation) {
  const { version: __version, ...record } = operationSnapshot(row);
  return record;
}
