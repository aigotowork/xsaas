/** @aiPurpose Regress localized read boundaries and independent Queue availability in server markup. */
import { renderToStaticMarkup } from "react-dom/server";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { describe, expect, test } from "vitest";
import { ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { CloudflareQueueTable, D1ScheduledJobsTable } from "./jobs-tables";

async function renderDiagnostics({ locale, children }: { locale: Locale; children: ReactNode }) {
  return renderToStaticMarkup(<AppIntlProvider locale={locale} messages={await loadCatalog(locale)}><NuqsTestingAdapter>{children}</NuqsTestingAdapter></AppIntlProvider>);
}

describe.each(ENABLED_LOCALES)("scheduler diagnostics in %s", (locale) => {
  test("discloses the supplied D1 limit even when no rows are returned", async () => {
    const t = await getTranslator({ locale, namespace: "Client.Admin.Operations.Jobs" });
    const limit = 7;
    const markup = await renderDiagnostics({ locale, children: <D1ScheduledJobsTable jobs={[]} limit={limit} /> });
    expect(markup).toContain(t("d1Scope", { count: 0, limit }));
    expect(markup).toContain(t("noPendingJobs"));
  });

  test("keeps ready metrics visible when the message preview is not configured", async () => {
    const t = await getTranslator({ locale, namespace: "Client.Admin.Operations.Jobs" });
    const markup = await renderDiagnostics({ locale, children: <CloudflareQueueTable
      limit={4}
      queueMetrics={{ status: "ready", queueName: "fixture-queue", backlogCount: 13, backlogBytes: 1024, oldestMessageTimestamp: null }}
      queuePreview={{ status: "missing-config", queueName: "fixture-queue", missing: ["FIXTURE_API_TOKEN"] }} /> });
    expect(markup).toContain(t("backlogMessages"));
    expect(markup).toContain("13");
    expect(markup).toContain(t("previewNotConfigured"));
    expect(markup).toContain("FIXTURE_API_TOKEN");
    expect(markup).not.toContain(t("noPreviewMessages"));
  });

  test("keeps an empty preview distinct from unavailable backlog metrics", async () => {
    const t = await getTranslator({ locale, namespace: "Client.Admin.Operations.Jobs" });
    const limit = 4;
    const markup = await renderDiagnostics({ locale, children: <CloudflareQueueTable
      limit={limit}
      queueMetrics={{ status: "missing-binding", queueName: "fixture-queue", message: "unavailable" }}
      queuePreview={{ status: "ready", queueName: "fixture-queue", queueId: "fixture-id", messages: [] }} /> });
    expect(markup).toContain(t("metricsUnavailable"));
    expect(markup).toContain(t("previewScope", { count: 0, limit }));
    expect(markup).toContain(t("noPreviewMessages"));
  });
});
