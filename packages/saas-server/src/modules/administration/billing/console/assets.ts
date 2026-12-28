import type { AdminBillingDependencies } from "../ports";
/** @aiPurpose Gate the customer assets and operation console with the live platform staff principal. */
import "server-only";
import { cache } from "react";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { findAssetWorkspaces, getCurrentAssets, listAssetGrants, listAdminOperations, getAdminOperation, listOperationAllocations, type BillingQueryInput, type AssetWorkspaceQueryInput, type OperationLookupInput, type OperationQueryInput } from "@xsaas/saas-server/modules/billing/queries/index.ts";
import { createBillingLedger } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { requireAdminBillingTarget } from "../workspaces";

/** @aiPurpose Find personal/shared customer accounts by persisted identity. @aiUsage Customer asset directory RSC. */
export async function readAssetWorkspaces({ dependencies, input }: { dependencies: AdminBillingDependencies; input: AssetWorkspaceQueryInput }) {
  await dependencies.requireAdmin();
  return findAssetWorkspaces({ input, runtime: dependencies.runtime });
}

/** @aiPurpose Read exact current assets after proving the actual target. @aiUsage Workspace detail; this runs exact-target recovery as documented by the domain. */
const readCurrentAssetsCached = cache(async (dependencies: AdminBillingDependencies, workspaceId: string, resourceKind?: string, resourceId?: string) => {
  await dependencies.requireAdmin();
  const target: BillingTarget = { workspaceId, ...(resourceKind && resourceId ? { resource: { kind: resourceKind, id: resourceId } } : {}) };
  const canonicalTarget = await requireAdminBillingTarget({ dependencies, input: target });
  return getCurrentAssets({ target: canonicalTarget, runtime: dependencies.runtime });
});

/** @aiPurpose Search retained operations across an explicit staff scope without effects. @aiUsage Platform consumption directory. */
export async function readConsoleOperations({ dependencies, input }: { dependencies: AdminBillingDependencies; input: OperationQueryInput }) {
  await dependencies.requireAdmin();
  return listAdminOperations({ input, runtime: dependencies.runtime });
}

/** @aiPurpose Read retained source grants for the selected staff scope. @aiUsage Customer including-resource source table. */
export async function readConsoleAssetGrants({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingQueryInput }) {
  await dependencies.requireAdmin();
  return listAssetGrants({ input, runtime: dependencies.runtime });
}

/** @aiPurpose Read an original operation and three independently paged evidence streams. @aiUsage Platform or workspace operation details. */
export async function readConsoleOperation({ dependencies, input: { input, allocationsCursor, eventsCursor, ledgerCursor } }: { dependencies: AdminBillingDependencies; input: {
  input: OperationLookupInput;
  allocationsCursor?: string;
  eventsCursor?: string;
  ledgerCursor?: string;
} }) {
  await dependencies.requireAdmin();
  const detail = await getAdminOperation({ input, runtime: dependencies.runtime });
  if (!detail) {
    return null;
  }
  const { operation } = detail;
  const ledger = createBillingLedger({ repo: dependencies.runtime.repo.ledger, now: () => dependencies.runtime.now });
  const evidence = { target: operation.target, operationId: operation.operationId, limit: 25 };
  const [allocations, events, entries] = await Promise.all([
    listOperationAllocations({ input: { scope: { kind: "target", target: operation.target }, operationId: operation.operationId,
      page: { limit: 25, cursor: allocationsCursor } }, runtime: dependencies.runtime }),
    ledger.listEvents({ ...evidence, cursor: eventsCursor }),
    ledger.listLedger({ ...evidence, cursor: ledgerCursor }),
  ]);
  return { ...detail, allocations, events, ledger: entries };
}

export function readCurrentAssets({ dependencies, input }: { dependencies: AdminBillingDependencies; input: { workspaceId: string; resourceKind?: string; resourceId?: string } }) {
  return readCurrentAssetsCached(dependencies, input.workspaceId, input.resourceKind, input.resourceId);
}
