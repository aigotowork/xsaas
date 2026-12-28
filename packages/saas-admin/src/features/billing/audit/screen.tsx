import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingWorkbenchConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readAdminBillingAudit } = browserActionClient;

/** @aiPurpose Investigate billing process events by actor, action, source and object. */
import { rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { AdminHelpPopover } from "../../_components/console/admin-help-popover";

import { parseWorkbenchAuditQuery, workbenchHref } from "@xsaas/saas-server/modules/administration/billing/console/workbench-query.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../_components/billing-resource-shortcuts";
import { WorkbenchFilters } from "../_workbench/filters";
import { AuditTable, WorkbenchReadError } from "../_workbench/tables";
import { WorkbenchPaging, workbenchWindowSearch } from "../_workbench/page-tools";

/** @aiPurpose Preserve event grain and sequence order. @aiUsage Platform billing audit. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const raw = searchParams;
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingWorkbenchConsoleMessages });
  let state;
  try {
    const input = parseWorkbenchAuditQuery({ query: raw });
    state = {
      query: {
        ...workbenchWindowSearch({ query: raw, input }),
        timeField: input.timeField,
      },
      data: await readAdminBillingAudit(input, { signal }),
    };
  } catch (error) {
    rethrowAdminAdmission(error);
    rethrowAdminAdmission(error);
  }
  return (
    <AdminPage variant="list"
      title={t.auditTitle()}
      extra={
        <nav className="flex flex-wrap items-center gap-4">
          <AdminHelpPopover title={t.coverageTitle()}>{t.auditDescription()} {t.windowHelp()}</AdminHelpPopover>
          <Link href="/admin/billing">{t.title()}</Link>
          <Link href="/admin/billing/audit/reviews">{t.reviews()}</Link>
        </nav>
      }
    >
      <div className="billing-workspace">
        <BillingResourceShortcuts />
        <WorkbenchFilters mode="audit" query={state?.query ?? raw} />
        {state ? (
          <>
            <AuditTable
              items={state.data.items}
              returnTo={workbenchHref({
                path: "/admin/billing/audit",
                query: state.query,
              })}
            />
            <WorkbenchPaging
              path="/admin/billing/audit"
              query={state.query}
              nextCursor={state.data.nextCursor}
            />
          </>
        ) : (
          <WorkbenchReadError />
        )}
      </div>
    </AdminPage>
  );
}
