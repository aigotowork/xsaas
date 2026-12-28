/** @aiPurpose Example does not install commerce; trusted Billing consumers fail closed. */
import "server-only";
import type { UninstalledApplicationBilling } from "@xsaas/saas-server/composition/billing/selection.ts";

export const applicationBilling = { installed: false } satisfies UninstalledApplicationBilling;
