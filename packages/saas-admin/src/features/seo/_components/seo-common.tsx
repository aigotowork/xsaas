/** @aiPurpose Present native directory evidence and consistent SEO workspace navigation. */
"use client";
import { clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Button, Descriptions, Flex, Pagination, Tag, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { DirectoryBasis, InventoryCount } from "@xsaas/saas-server/modules/seo/pages/index.ts";
import { AdminHelpPopover } from "../../_components/console/admin-help-popover";

/** @aiPurpose Keep unknown counts distinct from known zero. @aiUsage Any native InventoryCount projection. */
export function SeoCount({ count }: { count: InventoryCount }) {
  const t = useMessages(clientAdminSeoMessages);
  return <>{count.state === "known" ? t.knownCount( { count: count.value }) : t.unknownCount( { count: count.observed })}</>;
}

/** @aiPurpose Expose provenance, collection limits and source availability together. @aiUsage Overview, list and tree use their own native result basis. */
export function SeoDirectoryBasis({ basis }: { basis: DirectoryBasis }) {
  const t = useMessages(clientAdminSeoMessages);
  return <Flex vertical gap="middle">
    <Flex wrap align="center" gap="small">
      {basis.completeness === "complete" ? <Tag>{t.completeness.complete()}</Tag> : <Alert type="warning" showIcon message={t.format(`completeness.${basis.completeness}`)} />}
      <AdminHelpPopover title={t.directoryBasis()}>
        <Typography.Paragraph>{t.basisHelp()}</Typography.Paragraph>
        <Typography.Paragraph>{t.liveBasisHelp()}</Typography.Paragraph>
        <Typography.Paragraph>{t.sortHelp()}</Typography.Paragraph>
        <Descriptions size="small" column={1} items={[
          { key: "read", label: t.collectedAt(), children: basis.collectedAt },
          { key: "config", label: t.configurationRevision(), children: basis.configurationRevision },
          { key: "release", label: t.contentRelease(), children: basis.contentRelease },
        ]} />
        <Flex wrap gap="small">{basis.sources.map((source) => <Tag key={source.sourceId}>
          {source.sourceId}: {t.format(`sourceState.${source.state}`)}{source.failureCode ? ` · ${source.failureCode}` : ""}{source.revision ? ` · ${source.revision}` : ""}
        </Tag>)}</Flex>
      </AdminHelpPopover>
    </Flex>
    {basis.sources.filter((source) => source.state !== "complete").map((source) => <Tag key={source.sourceId} color="warning">
      {source.sourceId}: {t.format(`sourceState.${source.state}`)}{source.failureCode ? ` · ${source.failureCode}` : ""}
    </Tag>)}
    {basis.diagnostics.length > 0 && <Alert type="warning" message={t.diagnostics()} description={
      <ul>{basis.diagnostics.map((item, index) => <li key={`${item.code}:${index}`}>{item.code}{item.sourceId ? ` · ${item.sourceId}` : ""}</li>)}</ul>
    } />}
  </Flex>;
}

/** @aiPurpose Explain invalid or ambiguous query state without substituting a target. @aiUsage Directory and detail input rejection. */
export function SeoQueryError() {
  const t = useMessages(clientAdminSeoMessages);
  return <Alert type="error" showIcon message={t.invalidQuery()} description={t.invalidQueryHelp()}
    action={<Link href="/admin/seo/pages">{t.reset()}</Link>} />;
}

/** @aiPurpose Navigate known or observed windows without inventing a last page. @aiUsage After full-basis filtering and aggregation. */
export function SeoPaging({ page, pageSize, total, hasMore, onChange }: { page: number; pageSize: number; total: InventoryCount | undefined; hasMore: boolean; onChange: (page: number) => void }) {
  const t = useMessages(clientAdminSeoMessages);
  if (total?.state === "known") {
    return <Pagination current={page} pageSize={pageSize} total={total.value} showSizeChanger={false} onChange={onChange} />;
  }
  return <Flex wrap align="center" gap="middle">
    <Button disabled={page <= 1} onClick={() => onChange(page - 1)}>{t.previous()}</Button>
    <Typography.Text>{t.currentPage( { page })}</Typography.Text>
    <Button disabled={!hasMore} onClick={() => onChange(page + 1)}>{t.next()}</Button>
    {!hasMore && <Typography.Text type="secondary">{t.observedEnd()}</Typography.Text>}
  </Flex>;
}
