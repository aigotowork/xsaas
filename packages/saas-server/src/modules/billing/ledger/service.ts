/** @aiPurpose Billing ledger public entry: atomic domain commands and exact-target history. */
import "server-only";
import type { BillingLedger, UsageCommandLookup, UsageOperation } from "./contracts";
import { createGrantMethods } from "./grants";
import { createHistoryMethods } from "./history";
import { createLedgerContext } from "./execution";
import type { BillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { createUsageMethods } from "./usage";

/**
 * @aiPurpose Construct the Billing domain with explicit persistence capabilities.
 * @aiUsage Supply a scoped Repo and optionally a trusted clock for tests.
 * @aiBehavior Authorization and external execution belong to callers; every write uses a guarded batch.
 */
export function createBillingLedger(input: { repo: BillingLedgerRepo; now?: () => number }): BillingLedger {
  const store = createLedgerContext(input);
  return { ...createGrantMethods(store), ...createUsageMethods(store), ...createHistoryMethods(store),
    lookupCommandResult: ({ kind, input: command }: UsageCommandLookup) => store.lookup<UsageOperation>({
      method: kind === "markStarted" ? "started" : kind === "markUnknown" ? "reconciliation_required" : kind, input: command }),
    getBookmark: () => store.repo.getBookmark() };
}

