/** @aiPurpose Staff operation search and detail contracts retain the original pricing and usage facts. */
import type { DefinitionRef, MeterDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { UsageOperation } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { BillingQueryInput, BillingQueryScope } from "../contracts";

export interface OperationQueryInput extends BillingQueryInput {
  operationId?: string;
  correlationId?: string;
  businessOperation?: string;
  meterRef?: DefinitionRef;
  state?: UsageOperation["state"];
  timeField?: "createdAt" | "updatedAt";
}

export interface OperationLookupInput {
  scope: BillingQueryScope;
  operationId: string;
}

export interface OperationDetail {
  operation: UsageOperation;
  meter: MeterDefinition;
  evaluatedAt: number;
  businessAdapter: "not_connected";
}
