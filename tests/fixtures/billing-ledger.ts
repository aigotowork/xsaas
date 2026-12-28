/** @aiPurpose Compose the native Ledger with a test-selected D1 session. */
import { createDatabaseClient } from "@xsaas/saas-cloudflare/database/index.ts";
import { createBillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { createBillingLedger } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
export function createTestBillingLedgerRepo(database: D1Database) {
  return createBillingLedgerRepo({ db: createDatabaseClient({ session: database.withSession("first-primary") }) });
}
export function createTestBillingLedger({ database, now }: { database: D1Database; now?: () => number }) {
  return createBillingLedger({ repo: createTestBillingLedgerRepo(database), now });
}
