/** @aiPurpose Retained audit evidence projection used by the staff console. */
/** @aiPurpose Retained audit evidence projection used by the staff console. */
import type { BillingEvent } from "../ledger/contracts";
export interface BillingAuditRecord {
  sequence: number; schemaVersion: number; eventId: string; scopeKey: string; workspaceId: string; resourceKind: string | null; resourceId: string | null;
  requestKey: string; type: string; operationId: string | null; grantId: string | null; actorKind: string; actorId: string;
  reason: string; correlationId: string; sourceKey: string | null; sourceId: string | null; packageId: string | null; packageRevision: number | null;
  meterId: string | null; meterRevision: number | null; fulfillmentId: string | null; change: BillingEvent["change"];
  occurredAt: number; createdAt: number; target: BillingEvent["target"];
}
