/** @aiPurpose Compile typed immutable Billing events inside their owning D1 batches. */
import "server-only";
import type { BillingDatabase } from "./database";
import type { BillingEventWrite } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { buildBillingEvent } from "./ledger-statements";

export async function commitBillingChange({ db, mutations, event }: {
  db: BillingDatabase; mutations: { sql: string; params: unknown[] }[]; event: BillingEventWrite;
}): Promise<void> {
  const descriptor = buildBillingEvent(event);
  const audit = { sql: descriptor.query, params: descriptor.values ?? [] };
  await db.$client.batch([...mutations, audit].map((write) => db.$client.prepare(write.sql).bind(...write.params)));
}
