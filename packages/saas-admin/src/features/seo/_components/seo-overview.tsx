/** @aiPurpose Connect directory trust and candidate decisions to actionable filtered navigation. */
"use client";
import { clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Col, Flex, Row } from "antd";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { AdminInventoryResult } from "@xsaas/saas-server/modules/seo/pages/index.ts";
import { adminSeoPagesHref } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import { SeoCount, SeoDirectoryBasis } from "./seo-common";

/** @aiPurpose Show service-owned counts with their exact basis. @aiUsage Authorized SEO overview; no HTTP observation is implied. */
export function SeoOverview({ basis, total, summary }: Pick<AdminInventoryResult, "basis" | "total" | "summary">) {
  const t = useMessages(clientAdminSeoMessages);
  const cards = [
    { label: "candidates", count: total, href: adminSeoPagesHref() },
    { label: "indexable", count: summary.indexable, href: adminSeoPagesHref({ indexable: "true" }) },
    { label: "inSitemap", count: summary.inSitemap, href: adminSeoPagesHref({ includeInSitemap: "true" }) },
  ] as const;
  return <Flex vertical gap="large">
    <SeoDirectoryBasis basis={basis} />
    <Row gutter={[16, 16]}>{cards.map((card) => <Col xs={24} md={8} key={card.label}>
      <Card title={t.format(card.label)}><Link href={card.href}><SeoCount count={card.count} /></Link></Card>
    </Col>)}</Row>
    <Card title={t.investigate()}><Flex wrap gap="large">
      <Link href={adminSeoPagesHref({ indexable: "false" })}>{t.excludedIndexing()}</Link>
      <Link href={adminSeoPagesHref({ includeInSitemap: "false" })}>{t.excludedSitemap()}</Link>
      <Link href={adminSeoPagesHref({ diagnosticCode: "route.owner_conflict" })}>{t.conflicts()}</Link>
      <Link href={adminSeoPagesHref({ reasonCode: "route.unmapped" })}>{t.unmapped()}</Link>
      <Link href={adminSeoPagesHref({ diagnosticCode: "metadata.title_missing" })}>{t.metadataIssues()}</Link>
    </Flex></Card>
    <Alert type="info" showIcon message={t.officialUnavailable()} description={t.observationHelp()} />
  </Flex>;
}
