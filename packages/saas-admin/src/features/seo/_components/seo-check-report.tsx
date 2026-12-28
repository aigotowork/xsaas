"use client";
import { clientAdminSeoChecksMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Render bounded observations with their coverage, independent from rule expectations and official indexing. */

import { Alert, Button, Card, Collapse, Descriptions, Flex, Select, Table, Tag } from "antd";
import { useEffect, useState } from "react";

import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { DEFAULT_ADMIN_TABLE_PAGE_SIZE } from "@xsaas/app/config/constants.ts";
import type { SeoCheckIssue, SeoCheckLevel, SeoCheckReport, SeoSitemapObservation } from "@xsaas/saas-server/modules/seo/checks/protocol/index.ts";
import { adminSeoDetailHref } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";

const ISSUE_LEVELS: readonly SeoCheckLevel[] = ["fatal", "error", "warning", "unverified"];

/** @aiPurpose Present one rules or HTTP report without implying site-wide success. @aiUsage Pass the original bounded report; its full counts remain visible under local filters. */
export function SeoCheckReportView({ report }: { report: SeoCheckReport }) {
  const t = useMessages(clientAdminSeoChecksMessages);
  const [level, setLevel] = useState<SeoCheckLevel>();
  const [rule, setRule] = useState<string>();
  const rules = [...new Set(report.issues.map((issue) => issue.ruleId))];
  const issues = report.issues.filter((issue) => (!level || issue.level === level) && (!rule || issue.ruleId === rule));

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card title={t.reportTitle()} extra={<Button onClick={() => { downloadEvidence({ id: report.reportId, value: report }); }}>{t.download()}</Button>}>
        <Flex vertical gap="middle">
          <ObservationNotice displayUntil={report.displayUntil} />
          <Descriptions column={{ xs: 1, md: 2 }} items={[
            { key: "id", label: t.reportId(), children: <code className="break-all">{report.reportId}</code> },
            { key: "execution", label: t.execution(), children: t.format(`executions.${report.execution}`) },
            { key: "time", label: t.observedAt(), children: report.finishedAt },
            { key: "basis", label: t.basisAt(), children: report.basis.directoryBasis.collectedAt },
            { key: "coverage", label: t.coverage(), children: t.coverageValue( { checked: report.coverage.checkedTargets, selected: report.coverage.selectedTargets, unverified: report.coverage.unverifiedTargets }) },
            { key: "requests", label: t.requests(), children: report.coverage.requestsUsed },
            { key: "total", label: t.knownTargets(), children: report.coverage.knownTargets.state === "known" ? report.coverage.knownTargets.value : t.atLeast( { count: report.coverage.knownTargets.observed }) },
          ]} />
          <Alert type="info" showIcon message={t.completionMeaning()} description={t.officialUnknown()} />
          <Flex wrap gap="small">{ISSUE_LEVELS.map((item) => <Tag key={item}>{t.format(`levels.${item}`)}: {report.issueCounts[item]}</Tag>)}</Flex>
          {(report.coverage.truncated || report.coverage.omissions.length > 0) && <Alert type="warning" showIcon message={t.partialCoverage()} description={<ul>{report.coverage.omissions.map((code, index) => <li key={`${code}:${index}`}><code>{code}</code></li>)}</ul>} />}
          <Flex wrap gap="small">
            <Select aria-label={t.levelFilter()} placeholder={t.levelFilter()} virtual={false} allowClear value={level} onChange={setLevel} className="min-w-44" options={ISSUE_LEVELS.map((value) => ({ value, label: t.format(`levels.${value}`) }))} />
            <Select aria-label={t.ruleFilter()} placeholder={t.ruleFilter()} virtual={false} allowClear value={rule} onChange={setRule} className="min-w-52" options={rules.map((value) => ({ value, label: value }))} />
          </Flex>
          <Table<SeoCheckIssue>
            rowKey={(issue, index) => `${issue.ruleId}:${issue.targetId}:${index}`}
            dataSource={issues}
            pagination={{ pageSize: DEFAULT_ADMIN_TABLE_PAGE_SIZE, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: 720 }}
            locale={{ emptyText: t.format(report.issues.length === 0 ? "noIssues" : "noMatchingIssues") }}
            columns={[
              { title: t.levelFilter(), dataIndex: "level", render: (value: SeoCheckLevel) => t.format(`levels.${value}`) },
              { title: t.ruleFilter(), dataIndex: "ruleId", render: (value: string) => <code>{value}</code> },
              { title: t.target(), render: (_, issue) => <IssueTarget issue={issue} /> },
              { title: t.expected(), dataIndex: "expected", render: (value?: string) => <span className="break-all">{value ?? t.notProvided()}</span> },
              { title: t.actual(), dataIndex: "actual", render: (value?: string) => <span className="break-all">{value ?? t.notProvided()}</span> },
            ]}
          />
          {report.issues.length < Object.values(report.issueCounts).reduce((total, count) => total + count, 0) && <Alert type="warning" message={t.issuesTruncated()} />}
          <Collapse items={[{ key: "observations", label: t.httpEvidence(), children: <Table
            rowKey="observationId"
            dataSource={report.observations}
            pagination={{ pageSize: DEFAULT_ADMIN_TABLE_PAGE_SIZE, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: 720 }}
            locale={{ emptyText: t.noHttpEvidence() }}
            columns={[
              { title: t.target(), dataIndex: "requestUrl", render: (url: string) => <code className="break-all">{url}</code> },
              { title: t.profile(), dataIndex: "profile" },
              { title: t.status(), dataIndex: "status", render: (status?: number) => status ?? t.notProvided() },
              { title: t.failure(), dataIndex: "failure", render: (failure?: string) => failure ? <code>{failure}</code> : t.notProvided() },
            ]}
            expandable={{ columnTitle: <span className="sr-only">{t.httpEvidence()}</span>, expandedRowRender: (observation) => <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all">{JSON.stringify(observation, null, 2)}</pre> }}
          /> }]} />
        </Flex>
      </Card>
      {report.sitemap && <SeoSitemapObservationView observation={report.sitemap} />}
    </div>
  );
}

/** @aiPurpose Display actual XML bytes as parsed evidence and provider-owned differences. @aiUsage Unobserved or omitted URLs remain unknown; this view never rebuilds XML from entries. */
export function SeoSitemapObservationView({ observation }: { observation: SeoSitemapObservation }) {
  const t = useMessages(clientAdminSeoChecksMessages);
  const differences = observation.differences;

  return (
    <Card title={t.xmlTitle()} extra={<Button onClick={() => { downloadEvidence({ id: observation.observationId, value: observation }); }}>{t.download()}</Button>}>
      <Flex vertical gap="middle">
        <ObservationNotice displayUntil={observation.displayUntil} />
        <Descriptions column={{ xs: 1, md: 2 }} items={[
          { key: "time", label: t.observedAt(), children: observation.fetchedAt },
          { key: "url", label: t.requestedUrl(), children: <code className="break-all">{observation.requestUrl}</code> },
          { key: "final", label: t.finalUrl(), children: <code className="break-all">{observation.finalUrl}</code> },
          { key: "status", label: t.status(), children: observation.status ?? t.notProvided() },
          { key: "type", label: t.contentType(), children: observation.contentType ?? t.notProvided() },
          { key: "xml", label: t.xmlValid(), children: t.format(observation.xmlValid === "unverified" ? "unverified" : observation.xmlValid ? "yes" : "no") },
          { key: "count", label: t.parsedEntries(), children: observation.totalParsed },
          { key: "comparison", label: t.comparison(), children: t.format(`comparisons.${differences.state}`) },
        ]} />
        {observation.failure && <Alert type="warning" showIcon message={t.xmlFailure()} description={<code>{observation.failure}</code>} />}
        {(!observation.bodyComplete || observation.entriesTruncated) && <Alert type="warning" showIcon message={t.xmlTruncated()} />}
        {differences.state !== "comparable" && <Alert type="info" showIcon message={t.comparisonLimited()} />}
        {observation.redirects.length > 0 && <Collapse items={[{
          key: "redirects", label: t.httpEvidence(),
          children: <pre className="whitespace-pre-wrap break-all">{JSON.stringify(observation.redirects, null, 2)}</pre>,
        }]} />}
        <Collapse items={(["missing", "unexpected", "duplicates", "mismatched"] as const).map((key) => ({
          key,
          label: `${t.format(`differences.${key}`)} (${differences[key].length})`,
          children: differences[key].length > 0 ? <ul>{differences[key].map((url, index) => <li key={`${url}:${index}`}><code className="break-all">{url}</code></li>)}</ul> : t.noReportedDifference(),
        }))} />
        <Table
          rowKey={(entry, index) => `${entry.loc}:${index}`}
          dataSource={observation.entries}
          pagination={{ pageSize: DEFAULT_ADMIN_TABLE_PAGE_SIZE, showSizeChanger: false, hideOnSinglePage: true }}
          scroll={{ x: 600 }}
          locale={{ emptyText: t.noXmlEvidence() }}
          columns={[
            { title: t.xmlUrl(), dataIndex: "loc", render: (value: string) => <code className="break-all">{value}</code> },
            { title: t.lastmod(), dataIndex: "lastmod", render: (value?: string) => value ?? t.notProvided() },
          ]}
          expandable={{ columnTitle: <span className="sr-only">{t.xmlTitle()}</span>, expandedRowRender: (entry) => <pre className="whitespace-pre-wrap break-all">{JSON.stringify(entry.alternates, null, 2)}</pre> }}
        />
        <Collapse items={[{ key: "cache", label: t.cacheEvidence(), children: <pre className="whitespace-pre-wrap break-all">{JSON.stringify(observation.cache, null, 2)}</pre> }]} />
      </Flex>
    </Card>
  );
}

function IssueTarget({ issue }: { issue: SeoCheckIssue }) {
  const t = useMessages(clientAdminSeoChecksMessages);
  if (!issue.candidate) {
    return <code className="break-all">{issue.targetId}</code>;
  }
  const target = issue.pageKey?.pathname ?? issue.targetId;
  return <Link href={adminSeoDetailHref({ candidate: issue.candidate })} target="_blank" rel="noopener noreferrer" aria-label={t.openTarget( { target })}>{target}</Link>;
}

function ObservationNotice({ displayUntil }: { displayUntil: string }) {
  const t = useMessages(clientAdminSeoChecksMessages);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const remaining = Date.parse(displayUntil) - Date.now();
    setExpired(remaining <= 0);
    if (remaining <= 0) {
      return;
    }
    const timer = window.setTimeout(() => { setExpired(true); }, remaining);
    return () => { window.clearTimeout(timer); };
  }, [displayUntil]);
  return <Alert type={expired ? "warning" : "info"} showIcon message={t.format(expired ? "stale" : "versionUnverified")} description={t.callerOwned()} />;
}

function downloadEvidence({ id, value }: { id: string; value: SeoCheckReport | SeoSitemapObservation }) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `seo-${id}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
