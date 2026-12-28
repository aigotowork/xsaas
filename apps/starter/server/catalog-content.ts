/// <reference types="vite/client" />
/** @aiPurpose Bundle this application's reviewed commercial explanations against its own catalog. */
import "server-only";
import { createCatalogContentRegistry } from "@xsaas/saas-server/modules/billing/catalog-content/registry.ts";
import { getCatalogRegistry } from "./catalog";

const modules = import.meta.glob("../catalog-content/**/*.json", { eager: true, import: "default" });
export const catalogContentSources = Object.fromEntries(Object.entries(modules).map(([path, value]) => [path.replace("../catalog-content/", ""), value]));
const registry = createCatalogContentRegistry({ document: getCatalogRegistry().document, sources: catalogContentSources });

/** @aiPurpose Read exact localized explanations for this application's published definitions. @aiUsage Staff and public pricing projections; no shared product fallback. */
export function getCatalogContentRegistry() {
  return registry;
}
