/** @aiPurpose Validate explicitly registered business ownership and collection adapters. */
import "server-only";
import type { BillingAdapters } from "./contracts";
import { definitionKey } from "../catalog/registry";

/** @aiPurpose Register real business adapters once at composition. @aiUsage Pass the result to createBillingService; no resource kind is trusted implicitly. */
export function createBillingAdapters(input: BillingAdapters): BillingAdapters {
  assertUnique(input.resources.map((adapter) => adapter.kind));
  assertUnique(input.capacities.map((adapter) => definitionKey(adapter.entitlement)));
  assertUnique(input.meters.map((adapter) => adapter.meter.id));
  return Object.freeze({
    resources: Object.freeze([...input.resources]),
    capacities: Object.freeze([...input.capacities]),
    meters: Object.freeze([...input.meters]),
  });
}

function assertUnique(keys: string[]): void {
  if (keys.some((key) => !key) || new Set(keys).size !== keys.length) {
    throw new Error("billing_adapter_duplicate_or_empty_key");
  }
}
