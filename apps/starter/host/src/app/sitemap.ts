import type { MetadataRoute } from "next"

// Keep the body behind build-sitemap.ts for cold-start cost. Workspace dashboards and billing
// stay authenticated, including API Key management, personal promotions, usage history and grant status. Their shared REST, MCP, SDK and CLI contract is discoverable
// through the existing public docs routes; never publish private billing resources in the sitemap.
// JSON contracts (recovery, public search and feedback included) are machine endpoints, not indexable pages.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return (await import("./build-sitemap")).buildSitemap()
}
