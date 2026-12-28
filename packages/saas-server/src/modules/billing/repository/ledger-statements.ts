/** @aiPurpose Compile Ledger facts and map expected optimistic D1 conflicts. */
import "server-only";
import type { BillingCommand, BillingEventChange, BillingEventWrite, LedgerFailureCode } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { canonical, requireString, targetFields, validateCommand } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { BillingStatement } from "./statements";
type Bind = string | number | null;
export function insert({ table, row }: { table: string; row: Record<string, Bind> }): BillingStatement {
  const columns = Object.keys(row);
  return { query: `INSERT INTO ${table} (${columns.map((column) => `"${column}"`).join(",")}) VALUES (${columns.map(() => "?").join(",")})`, values: Object.values(row) };
}

function eventBillingStatement({ input, type, now, operationId = null, grantId = null, eventId = crypto.randomUUID(),
  change, sourceKey = null, sourceId = null, packageRef, meter, fulfillmentId = null, occurredAt = now }: {
  input: BillingCommand;
  type: string;
  now: number;
  operationId?: string | null;
  grantId?: string | null;
  eventId?: string;
  change?: BillingEventChange;
  sourceKey?: string | null;
  sourceId?: string | null;
  packageRef?: DefinitionRef;
  meter?: DefinitionRef;
  fulfillmentId?: string | null;
  occurredAt?: number;
}): BillingStatement {
  return insert({ table: "billing_event", row: {
    eventId, schemaVersion: 1, ...targetFields(input.target), requestKey: input.requestKey, type, operationId, grantId,
    actorKind: input.actor.kind, actorId: input.actor.id, reason: input.reason,
    correlationId: input.correlationId, sourceKey, sourceId, packageId: packageRef?.id ?? null,
    packageRevision: packageRef?.revision ?? null, meterId: meter?.id ?? null, meterRevision: meter?.revision ?? null,
    fulfillmentId, change: canonical(change ?? { kind: "declined", code: type.slice("billing.".length) as LedgerFailureCode }),
    occurredAt, createdAt: now,
  } });
}

/**
 * @aiPurpose Include a typed process event in the commerce mutation's own atomic D1 batch.
 * @aiUsage Prepare this descriptor with the same session; eventId names an immutable logical fact.
 * @aiBehavior Duplicate event IDs are ignored; optional changes guard observes the preceding statement.
 */
export function buildBillingEvent(input: BillingEventWrite): BillingStatement {
  validateCommand(input.input);
  requireString(input.eventId);
  const statement = eventBillingStatement(input);
  const position = statement.query.lastIndexOf(" VALUES (");
  const columns = statement.query.slice(0, position);
  const parameters = statement.query.slice(position + " VALUES (".length, -1);
  return { ...statement, query: `${columns} SELECT ${parameters} WHERE ${input.onlyWhenPreviousChanged ? "changes() = 1" : "1"}
    ON CONFLICT("eventId") DO NOTHING` };
}

export function isRetryableConflict(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 6 && current; depth++) {
    const message = current instanceof Error ? current.message : String(current);
    if (/NOT NULL constraint failed: billing_receipt.guard|UNIQUE constraint failed: billing_(receipt|source|balance|allocation|grant)\./.test(message)) {
      return true;
    }
    current = current instanceof Error ? current.cause : null;
  }
  return false;
}

