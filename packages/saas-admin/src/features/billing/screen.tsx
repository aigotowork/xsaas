import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingWorkbenchConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readAdminBillingWorkbench } = browserActionClient;

/** @aiPurpose Open actual exception queues with source-specific next steps and sale blockers. */
import { rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

import { parseWorkbenchQuery, workbenchHref } from "@xsaas/saas-server/modules/administration/billing/console/workbench-query.ts";
import { SalesBlockers, WorkbenchResultHeading } from "./_workbench/workbench-results";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "./_components/billing-resource-shortcuts";
import { WorkbenchFilters } from "./_workbench/filters";
import { ExceptionTable, WorkbenchReadError } from "./_workbench/tables";
import { WorkbenchPaging, workbenchWindowSearch } from "./_workbench/page-tools";

/** @aiPurpose Investigate one declared exception population. @aiUsage Billing root; reads never perform cross-workspace recovery. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const raw = searchParams;
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingWorkbenchConsoleMessages });
  let state;
  try {
    const input = parseWorkbenchQuery({ query: raw });
    const query = {
      ...workbenchWindowSearch({ query: raw, input }),
      category: input.category,
      observedAt: String(input.observedAt),
    };
    state = { input, query, data: await readAdminBillingWorkbench(input, { signal }) };
  } catch (error) {
    rethrowAdminAdmission(error);
    rethrowAdminAdmission(error);
  }
  return (
    <AdminPage variant="workbench"
      title={t.title()}
      extra={
        <nav className="flex flex-wrap gap-4">
          <Link href="/admin/billing/audit">{t.audit()}</Link>
          <Link href="/admin/billing/audit/reviews">{t.reviews()}</Link>
        </nav>
      }
    >
      <div className="billing-workspace">
        <BillingResourceShortcuts />
        <WorkbenchFilters mode="exceptions" query={state?.query ?? raw} />
        {state ? (
          <>
            <WorkbenchResultHeading category={state.input.category} observedAt={state.input.observedAt} />
            <ExceptionTable
              items={state.data.exceptions.items}
              observedAt={state.input.observedAt}
              returnTo={workbenchHref({ query: state.query })}
            />
            <WorkbenchPaging
              path="/admin/billing"
              query={state.query}
              nextCursor={state.data.exceptions.nextCursor}
            />
            <SalesBlockers sales={state.data.sales} />
          </>
        ) : (
          <WorkbenchReadError />
        )}
      </div>
    </AdminPage>
  );
}
