/** @aiPurpose Pure billing scope identity, exact parameter encoding and integer validation. */
import type { BillingCommand } from "./contracts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";

const MAX_BILLING_TEXT_LENGTH = 2000;

export function targetKey(target: BillingTarget): string {
  return JSON.stringify([target.workspaceId, target.resource?.kind ?? null, target.resource?.id ?? null]);
}

export function targetFields(target: BillingTarget) {
  return { scopeKey: targetKey(target), workspaceId: target.workspaceId,
    resourceKind: target.resource?.kind ?? null, resourceId: target.resource?.id ?? null };
}

export function targetFromRow(row: TargetRow): BillingTarget {
  return { workspaceId: row.workspaceId, ...(row.resourceKind && row.resourceId
    ? { resource: { kind: row.resourceKind, id: row.resourceId } } : {}) };
}

export function canonical(value: unknown): string {
  return JSON.stringify(value, (_, part: unknown) => {
    if (part && typeof part === "object" && !Array.isArray(part)) {
      return Object.fromEntries(Object.entries(part).sort(([left], [right]) => left.localeCompare(right)));
    }
    return part;
  });
}

export function requireInteger({ value, minimum = 0 }: { value: number; minimum?: number }): void {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new Error("invalid_billing_integer");
  }
}

export function requireString(value: string): void {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_BILLING_TEXT_LENGTH) {
    throw new Error("invalid_billing_string");
  }
}

interface TargetRow { scopeKey: string; workspaceId: string; resourceKind: string | null; resourceId: string | null }

export function validateCommand(input: BillingCommand): void {
  for (const value of [input.target.workspaceId, input.requestKey, input.actor.id, input.reason, input.correlationId]) {
    requireString(value);
  }
  if (!["user", "system", "provider"].includes(input.actor.kind)) {
    throw new Error("invalid_billing_actor");
  }
  if (input.target.resource) {
    requireString(input.target.resource.kind); requireString(input.target.resource.id);
  }
}
