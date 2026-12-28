import type { AdminBillingDependencies } from "./ports";
/** @aiPurpose Compose immutable catalog inspection, shared draft validation and configured sales readiness for staff. */
import "server-only";

import { createCatalogDraft, cloneCatalogDraft, validateCatalogDraft, exportCatalogDraft, exportCatalogDraftFiles } from "@xsaas/saas-server/modules/billing/catalog/drafts.ts";
import { getReadiness } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";

const READINESS_BATCH_SIZE = 10;

/** @aiPurpose Read catalog terms and sales readiness. @aiUsage Staff server page only. */
export async function readAdminBillingCatalog({ dependencies }: { dependencies: AdminBillingDependencies }) {
  await dependencies.requireAdmin();
  const registry = dependencies.runtime.registry;
  const sales = await mapInBatches({
    items: registry.document.sales,
    batchSize: READINESS_BATCH_SIZE,
    fn: async (sale) => ({
      ...sale,
      readiness: await getReadiness({ productRef: sale.product, runtime: dependencies.runtime }),
    }),
  });
  return { document: registry.document, sales };
}

/** @aiPurpose Generate a type-specific catalog draft. @aiUsage Validated staff action input. */
export async function startAdminBillingDraft(
  { dependencies, input }: { dependencies: AdminBillingDependencies; input: Omit<Parameters<typeof createCatalogDraft>[0], "registry"> },
) {
  await dependencies.requireAdmin();
  return JSON.stringify(
    createCatalogDraft({ ...input, registry: dependencies.runtime.registry }),
    null,
    2,
  );
}

/** @aiPurpose Clone released JSON into a new revision. @aiUsage Never edits released terms. */
export async function cloneAdminBillingDraft(
  { dependencies, input }: { dependencies: AdminBillingDependencies; input: Omit<Parameters<typeof cloneCatalogDraft>[0], "registry"> },
) {
  await dependencies.requireAdmin();
  return JSON.stringify(
    cloneCatalogDraft({ ...input, registry: dependencies.runtime.registry }),
    null,
    2,
  );
}

/** @aiPurpose Validate draft references and immutability before export. @aiUsage Returns staff-only validation issues. */
export async function exportAdminBillingDraft({ dependencies, input: { json } }: { dependencies: AdminBillingDependencies; input: { json: string } }) {
  await dependencies.requireAdmin();
  let draft: unknown;
  try {
    draft = JSON.parse(json);
  } catch {
    return { success: false as const, issues: ["catalog_invalid_json"] };
  }
  const registry = dependencies.runtime.registry;
  const result = validateCatalogDraft({ draft, registry });
  if (!result.success) {
    return result;
  }
  return {
    success: true as const,
    filename: "billing-release.json",
    content: exportCatalogDraft({ draft: result.draft, registry }),
    files: exportCatalogDraftFiles({ draft: result.draft, registry }),
  };
}
