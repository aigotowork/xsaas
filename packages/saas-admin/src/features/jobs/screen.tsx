import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";
import { clientAdminOperationsMessages, clientAdminOperationsJobsMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Compose bounded scheduler diagnostics and independent Queue observations. */
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Suspense } from "react";
import { ExternalResourceShortcuts } from "@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx";

import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { CloudflareQueueTable, D1ScheduledJobsTable } from "./jobs-tables";
import { DEFAULT_SCHEDULED_JOBS_LIMIT } from "@xsaas/saas-server/modules/scheduler/policy.ts";
import { SCHEDULER_QUEUE_PREVIEW_LIMIT } from "@xsaas/saas-server/modules/scheduler/contracts.ts";

/** @aiPurpose Present pending D1 rows separately from Queue metrics and samples. @aiUsage Render inside the authenticated admin shell. */
export async function loadScreen({ locale: contextLocale, signal }: AdminScreenInput) {
  const [{ d1Jobs, queueMetrics, queuePreview }, t, tAdmin] = await Promise.all([
    browserActionClient.getAdminSchedulerStatus(undefined, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminOperationsJobsMessages }),
    getMessages({ locale: contextLocale, module: clientAdminOperationsMessages }),
  ]);

  return (
    <AdminPage
      title={t.title()}
      description={t.description()}
      breadcrumbs={[{ href: "/admin", title: tAdmin.admin() }, { title: t.title() }]}
      variant="workbench"
    >
      <>
        <div className="flex flex-col gap-6">
          <D1ScheduledJobsTable jobs={d1Jobs} limit={DEFAULT_SCHEDULED_JOBS_LIMIT} />
          <Suspense fallback={null}><ExternalResourceShortcuts area="scheduler" /></Suspense>
          <CloudflareQueueTable queueMetrics={queueMetrics} queuePreview={queuePreview} limit={SCHEDULER_QUEUE_PREVIEW_LIMIT} />
        </div>
      </>
    </AdminPage>
  );
}
