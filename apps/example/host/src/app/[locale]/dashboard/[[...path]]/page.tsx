import { ExampleClientApp } from "../../_components/runtime/product-app.tsx";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";

/** @aiPurpose Mount the same library SPA used by standalone Vite, preserving dashboard deep links.
 * @aiUsage Render through the selected app host; all workspace business reads use generated HTTP. */
export default async function ExampleDashboardPage() {
  return <ExampleClientApp locale={DEFAULT_LOCALE} messages={await loadCatalog(DEFAULT_LOCALE)} />;
}

