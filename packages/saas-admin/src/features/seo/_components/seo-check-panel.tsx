/** @aiPurpose Own one explicit check request and its ephemeral, downloadable evidence. */
"use client";
import { clientAdminSeoChecksMessages, type ClientAdminSeoChecksMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Button, Card, Space, Typography } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useEffect, useRef, useState } from "react";

import { useMessages } from "@xsaas/i18n/client.ts";
import { SEO_CHECK_ADMIN_MAX_PAGES, type SeoCheckReport, type SeoSitemapObservation } from "@xsaas/saas-server/modules/seo/checks/protocol/index.ts";
import type { PageKey } from "@xsaas/saas-server/modules/seo/pages/index.ts";

import { checkAdminSeoPagesAction as checkAdminSeoPages, checkAdminSeoSitemapAction as checkAdminSeoSitemap } from "@xsaas/app/generated/browser/content.ts";
import { SeoCheckReportView, SeoSitemapObservationView } from "./seo-check-report";
import { AdminHelpPopover } from "../../_components/console/admin-help-popover";

const NO_PAGES: readonly PageKey[] = [];

/** @aiPurpose Check known public pages or actual XML on demand. @aiUsage Selection changes release the previous session; never supply arbitrary URLs or snapshots. */
export function SeoCheckPanel(props: SeoCheckPanelProps) {
  return <CheckSession key={JSON.stringify([props.mode, props.pages])} {...props} />;
}

function CheckSession({ mode, pages = NO_PAGES }: SeoCheckPanelProps) {
  const t = useMessages(clientAdminSeoChecksMessages);
  const { message } = App.useApp();
  const pageAction = useAction(checkAdminSeoPages);
  const sitemapAction = useAction(checkAdminSeoSitemap);
  const [report, setReport] = useState<SeoCheckReport>();
  const [sitemap, setSitemap] = useState<SeoSitemapObservation>();
  const [error, setError] = useState<string>();
  const requestGeneration = useRef(0);
  const pending = pageAction.isExecuting || sitemapAction.isExecuting;
  const validSelection = mode === "sitemap" || (pages.length > 0 && pages.length <= SEO_CHECK_ADMIN_MAX_PAGES);
  const actionLabel = checkActionLabel({ t, pending, hasResult: Boolean(report || sitemap), mode });

  useEffect(() => () => { requestGeneration.current++; }, []);

  async function receiveResult(generation: number): Promise<void> {
    const result = mode === "sitemap"
      ? { mode: "sitemap" as const, response: await sitemapAction.executeAsync({}) }
      : { mode: "pages" as const, response: await pageAction.executeAsync({ pages: [...pages] }) };
    if (generation !== requestGeneration.current) {
      return;
    }
    if (!result.response?.data) {
      setError(result.response?.serverError?.message ?? t.resultMissing());
      return;
    }
    if (result.mode === "sitemap") {
      setSitemap(result.response.data);
    } else {
      setReport(result.response.data);
    }
    void message.info(t.received());
  }

  async function run() {
    const generation = ++requestGeneration.current;
    setError(undefined);
    try {
      await receiveResult(generation);
    } catch {
      if (generation === requestGeneration.current) {
        setError(t.resultMissing());
      }
    }
  }

  return (
    <section aria-label={t.title()} aria-busy={pending} className="flex flex-col gap-4">
      <CheckControls mode={mode} pages={pages} pending={pending} validSelection={validSelection} actionLabel={actionLabel}
        hasPrevious={Boolean(report || sitemap)} error={error} onRun={() => { void run(); }} />
      {report && <SeoCheckReportView key={report.reportId} report={report} />}
      {sitemap && <SeoSitemapObservationView key={sitemap.observationId} observation={sitemap} />}
    </section>
  );
}

function CheckControls({ mode, pages, pending, validSelection, actionLabel, hasPrevious, error, onRun }: {
  mode: SeoCheckPanelProps["mode"]; pages: readonly PageKey[]; pending: boolean; validSelection: boolean;
  actionLabel: string; hasPrevious: boolean; error?: string; onRun: () => void;
}) {
  const t = useMessages(clientAdminSeoChecksMessages);
  return (
    <Card title={mode === "sitemap" ? t.xmlTitle() : t.title()} extra={<AdminHelpPopover title={t.execution()}><Typography.Paragraph>{t.explicitOnly()}</Typography.Paragraph><Typography.Paragraph>{t.scope({ count: pages.length, max: SEO_CHECK_ADMIN_MAX_PAGES })}</Typography.Paragraph></AdminHelpPopover>}>
      <Space direction="vertical" size="middle" className="w-full">
        {pages.length > 0 && <ul>{pages.map((page) => <li key={`${page.locale}:${page.pathname}`}><code className="break-all">{page.pathname}</code> ({page.locale})</li>)}</ul>}
        <Typography.Text type="secondary">{t.callerOwned()}</Typography.Text>
        {!validSelection && <Alert type="warning" showIcon message={t.selectPages( { max: SEO_CHECK_ADMIN_MAX_PAGES })} />}
        <Button type="primary" aria-label={actionLabel} aria-busy={pending} loading={pending} disabled={!validSelection || pending} onClick={onRun}>
          {actionLabel}
        </Button>
        <CheckFeedback pending={pending} hasPrevious={hasPrevious} error={error} />
      </Space>
    </Card>
  );
}

function checkActionLabel({ t, pending, hasResult, mode }: {
  t: ClientAdminSeoChecksMessages;
  pending: boolean; hasResult: boolean; mode: SeoCheckPanelProps["mode"];
}): string {
  return pending ? t.waiting() : hasResult ? t.recheck() : mode === "sitemap" ? t.checkXml() : t.checkPages();
}

function CheckFeedback({ pending, hasPrevious, error }: { pending: boolean; hasPrevious: boolean; error?: string }) {
  const t = useMessages(clientAdminSeoChecksMessages);
  return <>
    <div role="status" aria-live="polite">{pending && t.waitingDescription()}</div>
    {pending && hasPrevious && <Alert type="info" message={t.previousResult()} />}
    {error && <Alert type="error" showIcon message={error} description={t.retryDescription()} />}
  </>;
}

interface SeoCheckPanelProps {
  mode: "pages" | "sitemap";
  pages?: readonly PageKey[];
}
