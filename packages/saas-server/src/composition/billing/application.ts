/** @aiPurpose Resolve only the statically selected application's Billing installation. */
import "server-only";
import { applicationBilling } from "@xsaas/app/server/billing.ts";
import { createDatabaseClient, getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { ApplicationBilling, BillingInvocation, InstalledApplicationBilling } from "./contracts";

export function requireApplicationBilling(): InstalledApplicationBilling {
  const selection = getApplicationBilling();
  if (!selection.installed) {
    throw new ActionError("PRECONDITION_FAILED", { key: "Client.BillingPlatform.errorBillingDisabled" });
  }
  return selection;
}

export function getApplicationBilling(): ApplicationBilling {
  return applicationBilling;
}

export function isApplicationBillingEnabled(): boolean {
  const selection = getApplicationBilling();
  return selection.installed && selection.isEnabled();
}

export function createBillingInvocation({ db, database, now = Date.now() }: {
  db?: BillingInvocation["db"];
  database?: D1Database;
  now?: number;
} = {}): BillingInvocation {
  return { db: db ?? (database ? createDatabaseClient({ session: database.withSession("first-primary") }) : getDB()), now };
}
