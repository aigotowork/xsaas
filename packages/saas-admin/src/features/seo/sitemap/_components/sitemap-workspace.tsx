/** @aiPurpose Keep current rule expectations separate from ephemeral actual XML observations. */
"use client";
import { clientAdminSeoChecksMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Descriptions, Flex, Table, Typography } from "antd";
import { DEFAULT_ADMIN_TABLE_PAGE_SIZE } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { CandidateRef, DirectorySnapshot } from "@xsaas/saas-server/modules/seo/pages/index.ts";

import { SeoCheckPanel } from "../../_components/seo-check-panel";

/** @aiPurpose Present a bounded expected list and an explicit XML check. @aiUsage Pass only core-projected entries from one authorized directory basis. */
export function SeoSitemapWorkspace({ basis, completeness, count, entries, sitemapUrl }: SeoSitemapWorkspaceProps) {
  const t = useMessages(clientAdminSeoChecksMessages);
  return (
    <Flex vertical gap="middle">
      <Card title={t.expectedXml()}>
        <Flex vertical gap="middle">
          <Descriptions column={1} items={[
            { key: "basis", label: t.basisAt(), children: basis },
            { key: "count", label: t.expectedCount(), children: completeness === "complete" ? count : t.atLeast( { count }) },
          ]} />
          {completeness !== "complete" && <Alert type="warning" showIcon message={t.expectedUnavailable()} />}
          {entries.length < count && <Alert type="info" message={t.expectedTruncated( { shown: entries.length, count })} />}
          <Typography.Link href={sitemapUrl} target="_blank" rel="noopener noreferrer">{t.openXml()}</Typography.Link>
          <Table
            rowKey={(entry) => JSON.stringify(entry.candidate)}
            dataSource={entries}
            scroll={{ x: 600 }}
            pagination={{ pageSize: DEFAULT_ADMIN_TABLE_PAGE_SIZE, showSizeChanger: false, hideOnSinglePage: true }}
            locale={{ emptyText: t.noExpectedEntries() }}
            columns={[
              { title: t.xmlUrl(), dataIndex: "canonical", render: (url?: string) => <code className="break-all">{url ?? t.notProvided()}</code> },
              { title: t.lastmod(), dataIndex: "lastModified", render: (at?: string) => at ?? t.notProvided() },
            ]}
          />
          <Alert type="info" showIcon message={t.officialUnknown()} description={t.expectedOnly()} />
        </Flex>
      </Card>
      <SeoCheckPanel mode="sitemap" />
    </Flex>
  );
}

interface SeoSitemapWorkspaceProps {
  basis: string;
  completeness: DirectorySnapshot["completeness"];
  count: number;
  sitemapUrl: string;
  entries: readonly { candidate: CandidateRef; canonical?: string; lastModified?: string }[];
}
