/** @aiPurpose Explain exact candidate decisions and locate the owning content or code source. */
"use client";
import { clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Col, Descriptions, Flex, Row, Tag, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { selectAdminSeoPublicPageKey } from "@xsaas/saas-server/modules/administration/seo/presentation.ts";
import type { AdminInventoryRow, CandidateRef, SourceReadState } from "@xsaas/saas-server/modules/seo/pages/index.ts";
import { adminSeoDetailHref, adminSeoPagesHref } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import { SeoCheckPanel } from "./seo-check-panel";

/** @aiPurpose Keep rule expectations, absent observations and source actions visible together. @aiUsage Exact-candidate detail, including missing and disabled sources. */
export function SeoPageDetail({ row, source, candidate, readAt, back, publicHref }: SeoPageDetailProps) {
  const t = useMessages(clientAdminSeoMessages);
  return <Flex vertical gap="large">
    {back.lost && <Alert type="warning" message={t.returnLost()} />}
    <Descriptions column={{ xs: 1, md: 2 }} size="small" items={[
      { key: "kind", label: t.sourceKind(), children: candidate.source.kind },
      { key: "source", label: t.source(), children: candidate.source.sourceId },
      { key: "record", label: t.recordId(), children: <Typography.Text copyable>{candidate.source.recordId}</Typography.Text> },
      { key: "locale", label: t.contentLocale(), children: candidate.contentLocale },
      { key: "read", label: t.collectedAt(), children: readAt },
      { key: "state", label: t.sourceAvailability(), children: source ? t.format(`sourceState.${source.state}`) : t.notProvided() },
    ]} />
    {row ? <SeoFoundPage row={row} publicHref={publicHref} /> : <Alert type={source && source.state !== "complete" ? "warning" : "info"} showIcon
      message={t.format(source && source.state !== "complete" ? "sourceUnavailable" : "candidateMissing")}
      description={<Flex vertical gap="small"><span>{t.candidateMissingHelp()}</span>{source?.failureCode && <code>{source.failureCode}</code>}
        <Link href="/admin/config">{t.openConfiguration()}</Link></Flex>} />}
  </Flex>;
}

function SeoFoundPage({ row, publicHref }: { row: AdminInventoryRow; publicHref: string | undefined }) {
  const t = useMessages(clientAdminSeoMessages);
  const route = row.page.route;
  const checkable = selectAdminSeoPublicPageKey(row);
  return <Flex vertical gap="large">
      <Typography.Paragraph>{route?.state === "unmapped" ? t.unmapped() : route?.key.pathname}
        {route && route.state !== "unmapped" && <> · {t.urlLocale()}: {route.key.locale}</>}
      </Typography.Paragraph>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}><Card title={t.expected()}>
          <Flex vertical gap="middle">
            <span>{t.indexable()}: <Tag>{row.seo.indexable ? t.allowed() : t.excluded()}</Tag></span>
            <span>{t.inSitemap()}: <Tag>{row.seo.includeInSitemap ? t.included() : t.excluded()}</Tag></span>
            {[...new Set([...row.seo.indexReasons, ...row.seo.sitemapReasons].map((reason) => reason.code))].map((code) => <span key={code}>{t.format(`Reasons.${code}`)} <Typography.Text code>{code}</Typography.Text></span>)}
          </Flex>
        </Card></Col>
        <Col xs={24} lg={12}><Card title={t.actualXml()}><Typography.Paragraph>{t.notObserved()}</Typography.Paragraph><Link href="/admin/seo/sitemap">{t.openSitemap()}</Link></Card></Col>
        <Col xs={24} lg={12}><Card title={t.responseCheck()}><Typography.Paragraph>{t.notChecked()}</Typography.Paragraph></Card></Col>
        <Col xs={24} lg={12}><Card title={t.officialIndexing()}><Typography.Paragraph>{t.officialUnavailable()}</Typography.Paragraph></Card></Col>
      </Row>
      {row.seo.issues.length > 0 && <Alert type="warning" showIcon message={t.issues()} description={<ul>{row.seo.issues.map((issue) => <li key={issue.code}>{issue.severity} · {issue.code}</li>)}</ul>} />}
      {row.conflicts.length > 0 && <Card title={t.conflicts()}><Flex vertical gap="small">{row.conflicts.map((conflict, index) => <div key={`${conflict.code}:${index}`}>
        <Typography.Paragraph code>{conflict.code} · {conflict.key.locale} · {conflict.key.pathname}</Typography.Paragraph>
        <Flex wrap gap="middle">{conflict.candidates.map((other) => <Link key={adminSeoDetailHref({ candidate: other })} href={adminSeoDetailHref({ candidate: other })}>{other.source.sourceId} · {other.source.recordId} · {other.contentLocale}</Link>)}</Flex>
      </div>)}</Flex></Card>}
      <SeoResolvedMetadata row={row} />
      <SeoSourceLocation row={row} publicHref={publicHref} />
      {checkable ? <SeoCheckPanel mode="pages" pages={[checkable]} /> : <Alert type="info" message={t.notCheckable()} />}
  </Flex>;
}

function SeoResolvedMetadata({ row }: { row: AdminInventoryRow }) {
  const t = useMessages(clientAdminSeoMessages);
  return <Card title={t.metadata()}><Descriptions bordered column={1} size="small" items={[
        { key: "title", label: t.documentTitle(), children: row.seo.documentTitle || t.notProvided() },
        { key: "description", label: t.description(), children: row.seo.description || t.notProvided() },
        { key: "canonical", label: t.canonical(), children: <Typography.Text className="break-all" copyable={Boolean(row.seo.canonical)}>{row.seo.canonical || t.notProvided()}</Typography.Text> },
        { key: "alternates", label: t.languages(), children: <Flex vertical gap="small">{Object.entries(row.seo.languages).map(([locale, href]) => <Typography.Text key={locale} className="break-all">{locale}: {href}</Typography.Text>)}{Object.keys(row.seo.languages).length === 0 && t.notProvided()}</Flex> },
        { key: "robots", label: t.robots(), children: `${row.seo.robots.index ? "index" : "noindex"}, ${row.seo.robots.follow ? "follow" : "nofollow"}` },
        { key: "social", label: t.social(), children: <Flex vertical><span>{row.seo.social.title}</span><span>{row.seo.social.description}</span><Typography.Text className="break-all">{row.seo.social.image?.url || t.notProvided()}</Typography.Text></Flex> },
        { key: "type", label: t.openGraphType(), children: row.seo.openGraph.type },
        { key: "date", label: t.lastModified(), children: row.seo.lastModified || t.notProvided() },
        { key: "markdown", label: t.markdownAlternate(), children: row.seo.markdownAlternate?.url || t.notProvided() },
      ]} /></Card>;
}

function SeoSourceLocation({ row, publicHref }: { row: AdminInventoryRow; publicHref: string | undefined }) {
  const t = useMessages(clientAdminSeoMessages);
  const route = row.page.route;
  return <Card title={t.sourceLocation()}><Flex vertical gap="middle">
        {row.locator?.editorPath ? <Link href={row.locator.editorPath} target="_blank" rel="noopener noreferrer">{t.editCms()}</Link> : null}
        {row.locator?.repositoryPath ? <Typography.Text copyable code className="break-all">{row.locator.repositoryPath}</Typography.Text> : null}
        {!row.locator?.editorPath && !row.locator?.repositoryPath && <Typography.Paragraph>{t.locatorMissing()}</Typography.Paragraph>}
        <Typography.Paragraph>{row.page.candidate.source.kind === "cms" ? t.cmsEditHelp() : t.repositoryEditHelp()}</Typography.Paragraph>
        <Link href="/admin/config">{t.openConfiguration()}</Link>
        {publicHref && <a href={publicHref} target="_blank" rel="noopener noreferrer">{t.openPublic()}</a>}
        {route && route.state !== "unmapped" && <Link href={adminSeoPagesHref({ view: "tree", parentPath: route.key.pathname.substring(0, route.key.pathname.lastIndexOf("/")) || "/" })}>{t.locateInTree()}</Link>}
        <Alert type="info" message={t.publicationReceiptUnavailable()} />
      </Flex></Card>;
}

interface SeoPageDetailProps {
  row: AdminInventoryRow | null;
  source: SourceReadState | undefined;
  candidate: CandidateRef;
  readAt: string;
  publicHref: string | undefined;
  back: { href: string; lost: boolean };
}
