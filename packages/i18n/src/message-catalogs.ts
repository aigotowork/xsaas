/** Load the selected application's resources without a host, Worker or request dependency. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { MessageCatalog } from "@xsaas/app/generated/i18n/catalog.d.ts";
import { RESOURCE_LOADERS, RESOURCE_NAMESPACES } from "@xsaas/app/generated/i18n/resource-loaders.ts";
import { createMessageResources } from "./message-resources.ts";

export type { MessageTree } from "./message-resources.ts";
type LoadedCatalog = WidenMessages<MessageCatalog>;
type WidenMessages<Value> = Value extends string ? string
  : Value extends string[] ? string[]
    : { [Key in keyof Value]: WidenMessages<Value[Key]> };

const resources = createMessageResources<Locale>({ namespaces: RESOURCE_NAMESPACES, loaders: RESOURCE_LOADERS });
const catalogs = new Map<Locale, Promise<LoadedCatalog>>();

export const loadMessageNamespaces = resources.loadMessageNamespaces;

/** Explicit aggregate consumers may load the entire locale; scoped providers select namespaces. */
export function loadCatalog(locale: Locale): Promise<LoadedCatalog> {
  const pending = catalogs.get(locale);
  if (pending) {
    return pending;
  }
  const loaded = loadMessageNamespaces({ locale, namespaces: [""] }).then((catalog) => catalog as LoadedCatalog).catch((error: unknown) => {
    catalogs.delete(locale);
    throw error;
  });
  catalogs.set(locale, loaded);
  return loaded;
}

/** Enumerate authored locales without evaluating their message resources. */
export const CATALOG_LOADERS = Object.fromEntries(
  Object.keys(RESOURCE_LOADERS).map((locale) => [locale, () => loadCatalog(locale as Locale)]),
) as Record<Locale, () => Promise<LoadedCatalog>>;
