/** @aiPurpose Supply the native account's stored language preference to the framework locale pipeline. */
import "server-only";

import { getCurrentSession } from "@xsaas/saas-vinext/utils/auth.ts";

export async function readStoredLocale(): Promise<string | null> {
  return (await getCurrentSession())?.user?.preferredLocale ?? null;
}
