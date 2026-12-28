/** @aiPurpose Preserve bounded catalog filters and exact object identity across contextual navigation. */
import { catalogConsoleQuerySchema, type CatalogConsoleQuery } from "@xsaas/saas-server/modules/billing/schemas/catalog-console.schema.ts";
import type { CatalogIdentity } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";

const CATALOG_PATH = "/admin/billing/catalog";
const MAX_CATALOG_RETURN_LENGTH = 16_384;

/** @aiPurpose Convert URL filters into the canonical full-catalog query. @aiUsage Collection route searchParams. */
export function parseCatalogQuery(
  query: Record<string, string | string[] | undefined>,
): CatalogConsoleQuery {
  return catalogConsoleQuerySchema.parse({
    collection: query.collection || undefined,
    search: query.search || undefined,
    sales: query.sales || undefined,
    revision:
      typeof query.revision === "string" && query.revision !== ""
        ? Number(query.revision)
        : undefined,
    page: typeof query.page === "string" ? Number(query.page) : undefined,
    pageSize:
      typeof query.pageSize === "string" ? Number(query.pageSize) : undefined,
    selected: query.selected || undefined,
  });
}

/** @aiPurpose Serialize the full declared search scope. @aiUsage Localized links and router navigation. */
export function catalogCollectionHref(query: CatalogConsoleQuery): string {
  const params = new URLSearchParams({
    collection: query.collection,
    search: query.search,
    sales: query.sales,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.revision !== undefined) {
    params.set("revision", String(query.revision));
  }
  if (query.selected) {
    params.set("selected", query.selected);
  }
  return `${CATALOG_PATH}?${params}`;
}

/** @aiPurpose Link a fixed definition revision with a recoverable collection origin. @aiUsage Relationship and collection links. */
export function catalogDetailHref({
  identity,
  returnTo,
}: {
  identity: CatalogIdentity;
  returnTo?: string;
}): string {
  const path = `${CATALOG_PATH}/${identity.collection}/${encodeURIComponent(identity.id)}/${identity.revision}`;
  return returnTo
    ? `${path}?${new URLSearchParams({ returnTo: catalogReturnHref(returnTo) })}`
    : path;
}

/** @aiPurpose Restrict return navigation to known catalog destinations. @aiUsage Detail/editor return link from untrusted URL input. */
export function catalogReturnHref(value: unknown): string {
  if (typeof value !== "string" || value.length > MAX_CATALOG_RETURN_LENGTH) {
    return CATALOG_PATH;
  }
  const [path, query = ""] = value.split("?");
  if (path === `${CATALOG_PATH}/bindings`) {
    const origin = new URLSearchParams(query).get("returnTo");
    const parent = origin?.startsWith(`${CATALOG_PATH}?`)
      ? catalogReturnHref(origin)
      : CATALOG_PATH;
    return `${path}?${new URLSearchParams({ returnTo: parent })}`;
  }
  if (path === `${CATALOG_PATH}/editor`) {
    return path;
  }
  if (path !== CATALOG_PATH) {
    return CATALOG_PATH;
  }
  const params = Object.fromEntries(new URLSearchParams(query));
  const parsed = catalogConsoleQuerySchema.safeParse({
    ...params,
    revision: params.revision ? Number(params.revision) : undefined,
    page: params.page ? Number(params.page) : undefined,
    pageSize: params.pageSize ? Number(params.pageSize) : undefined,
  });
  return parsed.success ? catalogCollectionHref(parsed.data) : CATALOG_PATH;
}
