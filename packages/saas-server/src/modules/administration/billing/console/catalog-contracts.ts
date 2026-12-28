/** @aiPurpose Supply serializable live-admin catalog view contracts independently of the UI toolkit. */
import type { CatalogDetail, CatalogEntry } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";
import type { PaymentBinding, ProductReadiness } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { CatalogConsoleQuery } from "@xsaas/saas-server/modules/billing/schemas/catalog-console.schema.ts";

export interface CatalogProductReadiness {
  id: string;
  revision: number;
  readiness: ProductReadiness;
}

export interface CatalogCollectionView {
  query: CatalogConsoleQuery;
  entries: CatalogEntry[];
  total: number;
  readiness: CatalogProductReadiness[];
}

export interface CatalogDetailView extends CatalogDetail {
  readiness: ProductReadiness | null;
}

export interface CatalogBindingsView {
  products: CatalogCollectionView;
  bindings: Array<{ binding: PaymentBinding; readiness: ProductReadiness }>;
  environment: { accountId: string | null; mode: "test" | "live" };
}
