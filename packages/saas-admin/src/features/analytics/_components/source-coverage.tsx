/** @aiPurpose Display declared producer coverage independently of deployment readiness and observed GA data. */
"use client";

import { Alert, Flex, Tag, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminAnalyticsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { AnalyticsEventCoverage } from "@xsaas/saas-server/modules/analytics/index.ts";

/** @aiPurpose Make missing required producers visible before operators use a scenario or query. @aiUsage Supply coverage derived by the native catalog; automatic events remain a separate tag dependency. */
export function SourceCoverage({ coverage, automaticEvents }: SourceCoverageProps) {
  const t = useMessages(clientAdminAnalyticsMessages);
  const missing = coverage.extensionEvents.length > 0;
  const summary = (
    <Flex wrap gap="small" align="center">
      <Typography.Text strong>{t.sourceCoverage()}</Typography.Text>
      <Tag color={missing ? "warning" : "default"}>{t.format(`coverage.${coverage.status}`)}</Tag>
      {coverage.status !== "operational" && <span>{t.coverageSummary({ wired: coverage.wiredEvents.length, total: coverage.wiredEvents.length + coverage.extensionEvents.length })}</span>}
      {coverage.extensionEvents.map((name) => <Tag key={name} color="warning">{name}</Tag>)}
    </Flex>
  );
  return (
    <div className="mb-3 space-y-2">
      {missing ? <Alert type="warning" showIcon message={summary} /> : summary}
      {automaticEvents && automaticEvents.length > 0 && <Typography.Paragraph type="secondary"><code>{automaticEvents.join(", ")}</code> · {t.automaticEventDependency()}</Typography.Paragraph>}
      {coverage.limitations.length > 0 && <details>
        <summary className="cursor-pointer">{t.producerScope()}</summary>
        <ul className="space-y-2 ps-5">{coverage.limitations.map((limit) => <li key={limit}>{t.format(`wiringNotes.${limit}`)}</li>)}</ul>
      </details>}
    </div>
  );
}

interface SourceCoverageProps {
  coverage: AnalyticsEventCoverage;
  automaticEvents?: readonly string[];
}
