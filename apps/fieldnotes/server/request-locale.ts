import "server-only";
import { getCurrentSession } from "@xsaas/saas-server/composition/identity/current-session.ts";

/**
 * @aiPurpose Read Fieldnotes' native authenticated stored locale preference.
 * @aiUsage Called at the shared locale policy's preference step; request signals retain their normal ordering.
 */
export async function readStoredLocale(): Promise<string | null> {
  return (await getCurrentSession())?.user.preferredLocale ?? null;
}
