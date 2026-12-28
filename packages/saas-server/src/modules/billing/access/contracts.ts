/** @aiPurpose Typed server adapters for resource ownership, capacity and trusted usage collection. */
import type { BillingTarget, DefinitionRef } from "../catalog/contracts";
import type { CapacityAdmission } from "../ledger/contracts";

export interface BillingResourceAdapter {
  kind: string;
  getWorkspaceId(input: { resourceId: string }): Promise<string | null>;
}

export interface BillingCapacityCollector {
  entitlement: DefinitionRef;
  collect(input: { target: BillingTarget }): Promise<number>;
  admission: CapacityAdmission;
}

export interface BillingUsageCollector {
  /** Exact default rate; an active product's same meter ID overrides its revision. */
  meter: DefinitionRef;
  collect(input: { target: BillingTarget; executionId: string }): Promise<number>;
}

export interface BillingAdapters {
  resources: readonly BillingResourceAdapter[];
  capacities: readonly BillingCapacityCollector[];
  meters: readonly BillingUsageCollector[];
}

export interface AuthorizedBillingTarget {
  target: BillingTarget;
  actor: { kind: "user"; id: string };
}

export type BillingAccessIntent = "read" | "purchase" | "use";
