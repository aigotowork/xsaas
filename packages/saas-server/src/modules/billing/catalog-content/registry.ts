/** @aiPurpose Validate exact content identities and prevent explanations from replacing catalog rules. */
import { catalogContentSchema } from "@xsaas/saas-server/modules/billing/schemas/catalog-content.schema.ts";
import type { CatalogDocument } from "../catalog/contracts";
import type { CatalogContent } from "@xsaas/saas-server/modules/billing/schemas/catalog-content.schema.ts";
import type { CatalogContentRegistry } from "./contracts";

/** @aiPurpose Build explanation lookup with explicit missing-locale results. @aiUsage Pass the published catalog and canonical JSON source paths. */
export function createCatalogContentRegistry({
  document,
  sources,
}: {
  document: CatalogDocument;
  sources: Record<string, unknown>;
}): CatalogContentRegistry {
  const contents = new Map<string, CatalogContent>();
  for (const [path, source] of Object.entries(sources)) {
    const content = catalogContentSchema.parse(source);
    const key = contentPath(content);
    if (path !== key) {
      throw new Error(`catalog_content_identity_mismatch: ${path}`);
    }
    if (
      !document[content.collection].some(
        (entry) =>
          entry.id === content.id && entry.revision === content.revision,
      )
    ) {
      throw new Error(`catalog_content_unknown_definition: ${path}`);
    }
    Object.freeze(content.usageNotes);
    contents.set(key, Object.freeze(content));
  }
  return Object.freeze({
    get(input) {
      return contents.get(contentPath(input)) ?? null;
    },
  } satisfies CatalogContentRegistry);
}

function contentPath(
  input: Parameters<CatalogContentRegistry["get"]>[0],
): string {
  return `${input.locale}/${input.collection}/${input.id}/${input.revision}.json`;
}
