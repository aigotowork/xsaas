import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingMessages, clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

const { readBillingChoices, readBillingHistory, readBillingWorkspaceHeader, readConsoleAssetGrants, readCurrentAssets } = browserActionClient;

/** @aiPurpose Investigate workspace billing and carry reasoned actions to durable records. */
import { Card } from "antd";
import { billingHistorySchema } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { BillingHistoryFilters } from "../_components/history-filters";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

import { parseBillingHistoryQuery, billingHistoryHref } from "@xsaas/saas-server/modules/administration/billing/history.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../../_components/billing-resource-shortcuts";
import { BillingHistoryTable } from "../_components/history-table";
import { GrantForm } from "../_components/grant-form";
import { AdjustmentForm } from "../_components/adjustment-form";
import { CurrentAssetsPanel } from "../_components/current-assets";
import { ResourceSources } from "../_components/resource-sources";
import { AssetActions } from "../_components/asset-actions";

/** @aiPurpose Inspect one workspace and execute supported staff effects. @aiUsage Staff workspace detail route. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const { workspaceId } = params;
  const query = searchParams;
  const input = parseBillingHistoryQuery(query);
  const assetsT = await getMessages({ locale: contextLocale, module: clientAdminBillingAssetsConsoleMessages });
  if (query.scope === "resources") {
    const header = await readBillingWorkspaceHeader({ workspaceId: workspaceId }, { signal });
    const time = input.from !== undefined || input.until !== undefined ? { from: input.from ?? NaN, until: input.until ?? NaN } : undefined;
    const page = await readConsoleAssetGrants({ scope: { kind: "workspace", workspaceId, includeResources: true }, page: { limit: 25, cursor: input.cursor }, time }, { signal });
    return <AdminPage variant="detail" title={header.name}
      breadcrumbs={[{ title: assetsT.assetsTitle(), href: "/admin/billing/workspaces" }, { title: header.name }]}
      extra={<Link href={`/admin/billing/workspaces/${encodeURIComponent(workspaceId)}`}>{assetsT.workspace()}</Link>}><div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
      <ResourceSources workspaceId={workspaceId} page={page} cursor={input.cursor} time={time} />
      </div>
    </AdminPage>;
  }
  const assets = await readCurrentAssets({ workspaceId, ...(input.resourceKind && input.resourceId ? { resource: { kind: input.resourceKind, id: input.resourceId } } : {}) }, { signal });
  const [header, history, choices, t] = await Promise.all([
    readBillingWorkspaceHeader({ workspaceId: workspaceId }, { signal }),
    input.view === "balances" ? Promise.resolve({ view: "balances" as const, items: assets.balances, nextCursor: null }) : readBillingHistory({ workspaceId, input }, { signal }),
    readBillingChoices({}, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminBillingMessages }),
  ]);
  const target = {
    workspaceId,
    resource:
      input.resourceKind && input.resourceId
        ? { kind: input.resourceKind, id: input.resourceId }
        : undefined,
  };
  return (
    <AdminPage variant="detail"
      title={header.name}
      description={<span className="break-all font-mono text-xs">{header.slug} · {workspaceId}</span>}
      breadcrumbs={[{ title: assetsT.assetsTitle(), href: "/admin/billing/workspaces" }, { title: header.name }]}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        <nav className="flex flex-wrap gap-4">
          <Link href={`/admin/billing/workspaces/${encodeURIComponent(workspaceId)}`}>{assetsT.workspace()}</Link>
          <Link href={`/admin/billing/workspaces/${encodeURIComponent(workspaceId)}?scope=resources`}>{assetsT.resources()}</Link>
        </nav>
        <CurrentAssetsPanel assets={assets} requestKeys={Object.fromEntries(assets.persistedSources.map((grant) => [grant.grantId, createRandomId()]))} />
        <Card title={t.details()} className="min-w-0">
          <div className="flex min-w-0 flex-col gap-5">
            <nav className="flex flex-wrap gap-4">
              {billingHistorySchema.shape.view.unwrap().options.map((view) => (
                <Link
                  key={view}
                  aria-current={view === input.view ? "page" : undefined}
                  href={billingHistoryHref({
                    workspaceId,
                    input,
                    changes: {
                      view,
                      cursor: undefined,
                      state: undefined,
                      status: undefined,
                      type: undefined,
                      operationId: undefined,
                    },
                  })}
                >
                  {t.format(view)}
                </Link>
              ))}
            </nav>
            <BillingHistoryFilters workspaceId={workspaceId} input={input} />
            {input.view === "balances" && (
              <p className="text-sm text-muted-foreground">
                {t.currentBalancesHelp()}
              </p>
            )}
            <BillingHistoryTable
              history={history}
              requestKeys={Object.fromEntries(history.view === "grants" ? history.items.map((grant) => [grant.grantId, createRandomId()]) : [])}
              workspaceId={workspaceId}
              input={input}
            />
          </div>
        </Card>
        <AssetActions><div className="grid items-start gap-6 xl:grid-cols-2">
          <GrantForm
            target={target}
            packages={choices.packages}
            initialRequestKey={createRandomId()}
            now={Date.now()}
          />
          <AdjustmentForm
            target={target}
            wallets={choices.wallets}
            initialRequestKey={createRandomId()}
          />
        </div></AssetActions>
      </div>
    </AdminPage>
  );
}

