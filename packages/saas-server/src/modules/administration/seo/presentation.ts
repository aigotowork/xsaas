/** @aiPurpose Share the public response-check target used by list, detail and source navigation. */
import type { AdminInventoryRow, PageKey } from "@xsaas/saas-server/modules/seo/pages/index.ts";

/** @aiPurpose Select an actual public page without treating indexing policy as publication. @aiUsage UI target selection only; check actions independently revalidate authorization and scope. */
export function selectAdminSeoPublicPageKey(row: AdminInventoryRow): PageKey | undefined {
  return row.page.route.state === "served" && row.page.access === "public" && row.page.publication.state === "published"
    ? row.page.route.key : undefined;
}
