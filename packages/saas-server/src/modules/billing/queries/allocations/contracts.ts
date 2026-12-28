/** @aiPurpose Trace a consumption allocation through its durable bucket, grant and source. */
import type { BucketRecord, GrantRecord } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { BillingQueryInput } from "../contracts";

export interface AllocationQueryInput extends Omit<BillingQueryInput, "time"> {
  operationId: string;
}

/** Amount records cumulative reservation; consumed records the actual debit, never current hold. */
export interface OperationAllocation {
  allocationId: string;
  operationId: string;
  bucketId: string;
  amount: number;
  consumed: number;
  bucket: BucketRecord;
  grant: GrantRecord;
}
