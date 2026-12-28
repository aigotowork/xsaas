/// <reference types="vite/client" />
/** @aiPurpose Bundle only this application's published commercial definitions. */
import { catalogFromSources, createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";

const manifests = import.meta.glob("../catalog/manifest.json", { eager: true, import: "default" });
const modules = import.meta.glob("../catalog/{entitlements,wallets,packages,products,meters}/**/*.json", { eager: true, import: "default" });
const sources = Object.fromEntries(Object.entries(modules).map(([path, definition]) => [path.replace("../catalog/", ""), definition]));
const registry = createCatalogRegistry(catalogFromSources({ manifest: manifests["../catalog/manifest.json"], sources }));

/** @aiPurpose Read this application's validated immutable catalog without resource acquisition. @aiUsage Default selected-app composition; other consumers may inject createCatalogRegistry results directly. */
export function getCatalogRegistry() {
  return registry;
}
