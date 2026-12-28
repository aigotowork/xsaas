import "server-only";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import { assetWorkspaceQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/assets.ts";
import type { AssetWorkspaceQueryInput, CurrentAssets } from "./contracts";
import type { BillingQueryInput } from "../contracts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { getSummaryWithSources } from "@xsaas/saas-server/modules/billing/entitlements/service.ts";
import { createBillingLedger } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { queryLimit } from "../common";
export async function findAssetWorkspaces({ input, runtime }: { input: AssetWorkspaceQueryInput; runtime: CommerceRuntime }) {
  return runtime.repo.queries.findWorkspaces({ input: assetWorkspaceQuerySchema.parse(input), now: runtime.now });
}
export async function listAssetGrants({ input, runtime }: { input: BillingQueryInput; runtime: CommerceRuntime }) {
  queryLimit(input);
  return runtime.repo.queries.listGrants({ input, now: runtime.now });
}
/** @aiPurpose Observe exact current rights with recovery and then authoritative spendable balances. @aiUsage Customer detail only after target authorization, never platform collections. */
export async function getCurrentAssets({ target, runtime }: {
  target: BillingTarget;
  runtime: CommerceRuntime;
}): Promise<CurrentAssets> {
  const context = runtime;
  const { summary, persistedSources } = await getSummaryWithSources({ target, runtime: { ...runtime, now: context.now } });
  const balances = await createBillingLedger({ repo: runtime.repo.ledger, now: () => context.now }).getBalanceSummary({ target, now: context.now });
  const definitions = summary.entitlements.flatMap((entitlement) => entitlement.definitions.map((ref) => context.registry.getEntitlement(ref)));
  return { target, summary, definitions, persistedSources, balances, evaluatedAt: context.now,
    resourcePresentation: "not_connected", recovery: "exact_target_on_read" };
}
