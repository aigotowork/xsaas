import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readAssetWorkspaces } = browserActionClient;

/** @aiPurpose Find personal and shared billing customers using bounded cursor search. */

import { assetWorkspaceQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/assets.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../_components/billing-resource-shortcuts";
import { AssetDirectory } from "./_components/asset-directory";

/** @aiPurpose Load persisted customer identities without running asset recovery. @aiUsage Billing customer directory route. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const query = searchParams;
  const input = assetWorkspaceQuerySchema.parse({ search: query.search || undefined, kind: query.kind || undefined,
    page: { limit: 25, cursor: query.cursor || undefined } });
  const page = await readAssetWorkspaces(input, { signal });
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingAssetsConsoleMessages });
  return (
    <AdminPage variant="list"
      title={t.assetsTitle()}
      description={t.customerSearchHelp()}>
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        <AssetDirectory input={input} page={page} />
      </div>
    </AdminPage>
  );
}
