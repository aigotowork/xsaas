/** @aiPurpose Pure optimistic Ledger snapshots used by allocation and semantic persistence. */
import type { BillingTarget } from "../catalog/contracts";
import type { GrantRecord, BucketRecord, UsageOperation, BillingEvent, LedgerEntry } from "../ledger/contracts";

export interface GrantSnapshot extends GrantRecord { sourceRecordId: string; version: number; createdAt: number }
export interface BucketSnapshot extends BucketRecord { target: BillingTarget; balanceId: string; version: number; createdAt: number }
export interface OperationSnapshot extends UsageOperation { version: number }
export interface BalanceVersion { balanceId: string; version: number }
export interface LedgerBalanceSnapshot {
  balances: BalanceVersion[];
  buckets: BucketSnapshot[];
  grants: GrantSnapshot[];
  allocations: { bucketId: string; amount: number }[];
}
export interface BucketDelta { available?: number; held?: number; consumed?: number; expired?: number; reversed?: number; revoked?: boolean }
export interface BillingHistoryItems { operations: UsageOperation; grants: GrantRecord; buckets: BucketRecord; events: BillingEvent; ledger: LedgerEntry }
export interface BillingHistoryPosition { position: number; id: string }
