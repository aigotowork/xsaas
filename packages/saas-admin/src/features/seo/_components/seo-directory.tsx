/** @aiPurpose Browse native candidate windows and path groups without rebuilding the SEO model. */
"use client";
import { clientAdminSeoChecksMessages, clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState, useTransition } from "react";
import { ProTable, type ProColumns } from "@ant-design/pro-components";
import { Alert, Breadcrumb, Card, Empty, Flex, Segmented, Tag, Tree, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { SEO_CHECK_ADMIN_MAX_PAGES } from "@xsaas/saas-server/modules/seo/checks/protocol/index.ts";
import { selectAdminSeoPublicPageKey } from "@xsaas/saas-server/modules/administration/seo/presentation.ts";
import { candidateRefKey, pageKeyKey } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import type { AdminInventoryResult, AdminInventoryRow, AdminPathChildrenResult, InventoryCount, PageKey } from "@xsaas/saas-server/modules/seo/pages/index.ts";
import { adminSeoDetailHref, adminSeoPagesHref, type AdminSeoQuery } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import { SeoCount, SeoDirectoryBasis, SeoPaging } from "./seo-common";
import { SeoDirectoryFilters } from "./seo-directory-filters";
import { SeoCheckPanel } from "./seo-check-panel";
import { AdminHelpPopover } from "../../_components/console/admin-help-popover";
import "./seo-directory.css";

/** @aiPurpose Keep filtering, selection and tree navigation scoped to one actual read. @aiUsage RSC passes only its bounded projection and source choices. */
export function SeoDirectory({ query, inventory, tree, sources, collections, unavailableFilter }: SeoDirectoryProps) {
  const t = useMessages(clientAdminSeoMessages);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<readonly string[]>([]);
  const basis = inventory?.basis ?? tree?.basis;
  function navigate(changes: Partial<AdminSeoQuery>) {
    startTransition(() => router.push(adminSeoPagesHref({ ...query, page: 1, ...changes })));
  }
  const total = inventory?.filteredTotal ?? tree?.totalGroups;
  return <Flex vertical gap="large" aria-busy={pending}>
    {basis && <SeoDirectoryBasis basis={basis} />}
    <Card><SeoDirectoryFilters query={query} sources={sources} collections={collections}
      onApply={(values) => navigate({ ...values, ...(values.q ? { view: "list", pathPrefix: query.pathPrefix ?? (query.view === "tree" ? query.parentPath : undefined) } : {}) })}
      onReset={() => startTransition(() => router.push("/admin/seo/pages"))} /></Card>
    {unavailableFilter && <Alert type="warning" message={t.unavailableFilter()} />}
    <Segmented value={query.view} options={[{ value: "list", label: t.list() }, { value: "tree", label: t.tree() }]}
      onChange={(view) => navigate({ view: view === "tree" ? "tree" : "list" })} />
    {query.pathPrefix && <Tag closable onClose={() => navigate({ pathPrefix: undefined })}>{t.pathPrefix()}: {query.pathPrefix}</Tag>}
    <SeoDirectoryStatus query={query} total={total} />
    {inventory && <SeoCandidateTable query={query} inventory={inventory} pending={pending} selected={selected} onSelection={setSelected} />}
    {tree && <SeoPathGroups query={query} tree={tree} />}
    <SeoPaging page={query.page} pageSize={query.pageSize} total={total} hasMore={inventory?.hasMoreObserved ?? tree?.hasMoreObserved ?? false} onChange={(page) => navigate({ page })} />
  </Flex>;
}

function SeoCandidateTable({ query, inventory, pending, selected, onSelection }: {
  query: AdminSeoQuery; inventory: AdminInventoryResult; pending: boolean;
  selected: readonly string[]; onSelection: (keys: readonly string[]) => void;
}) {
  const t = useMessages(clientAdminSeoMessages);
  const checksT = useMessages(clientAdminSeoChecksMessages);
  const selectedPages = new Map<string, PageKey>();
  for (const row of inventory.rows) {
    const key = selectAdminSeoPublicPageKey(row);
    if (selected.includes(candidateRefKey(row.page.candidate)) && key) {
      selectedPages.set(pageKeyKey(key), key);
    }
  }
  const columns: ProColumns<AdminInventoryRow>[] = [
    { title: t.page(), key: "page", render: (_, row) => <Flex vertical gap="small">
      <Link href={adminSeoDetailHref({ candidate: row.page.candidate, query })}>{row.page.title || t.untitled()}</Link>
      <Typography.Text code>{row.page.route.state === "unmapped" ? t.unmapped() : row.page.route.key.pathname}</Typography.Text>
      <Typography.Text type="secondary">{row.page.candidate.contentLocale}{row.seo.key ? ` · ${row.seo.key.locale}` : ""}</Typography.Text>
    </Flex> },
    { title: t.source(), key: "source", render: (_, row) => <Flex vertical>
      <Tag>{row.page.candidate.source.kind}</Tag><span>{row.page.candidate.source.sourceId}</span><Typography.Text code>{row.page.candidate.source.recordId}</Typography.Text>
    </Flex> },
    { title: t.publication(), key: "publication", render: (_, row) => t.format(`publicationState.${row.page.publication.state}`) },
    { title: t.indexable(), key: "indexable", render: (_, row) => <Tag>{row.seo.indexable ? t.allowed() : t.excluded()}</Tag> },
    { title: t.inSitemap(), key: "sitemap", render: (_, row) => <Tag>{row.seo.includeInSitemap ? t.included() : t.excluded()}</Tag> },
    { title: t.reason(), key: "reasons", render: (_, row) => <Flex vertical gap="small">
      {[...new Set([...row.seo.indexReasons, ...row.seo.sitemapReasons].map((reason) => reason.code))].map((code) => <span key={code}>{t.format(`Reasons.${code}`)}</span>)}
      {row.seo.issues.map((issue) => <Tag key={issue.code}>{issue.code}</Tag>)}
    </Flex> },
  ];
  return <>
      <AdminHelpPopover title={checksT.choosePages()}><Typography.Paragraph>{t.selectionHelp({ max: SEO_CHECK_ADMIN_MAX_PAGES })}</Typography.Paragraph></AdminHelpPopover>
      <ProTable<AdminInventoryRow> rowKey={(row) => candidateRefKey(row.page.candidate)} columns={columns} dataSource={[...inventory.rows]}
        loading={pending} search={false} options={false} toolBarRender={false} pagination={false} scroll={{ x: 960 }}
        locale={{ emptyText: <Empty description={t.format(inventory.total.state === "known" && inventory.total.value === 0 ? "emptyDirectory" : "noResults")} /> }}
        rowSelection={{ selectedRowKeys: [...selected], onChange: (keys) => onSelection(keys.map(String)),
          columnTitle: <span className="sr-only">{checksT.choosePages()}</span>,
          getCheckboxProps: (row) => ({ "aria-label": row.page.title || t.untitled(), disabled: !selectAdminSeoPublicPageKey(row)
            || (selected.length >= SEO_CHECK_ADMIN_MAX_PAGES && !selected.includes(candidateRefKey(row.page.candidate))) }),
          hideSelectAll: true,
        }} />
      <SeoCheckPanel key={JSON.stringify([...selectedPages.keys()])} mode="pages" pages={[...selectedPages.values()]} />
  </>;
}

function SeoDirectoryStatus({ query, total }: { query: AdminSeoQuery; total?: InventoryCount }) {
  const t = useMessages(clientAdminSeoMessages);
  const outOfRange = total?.state === "known" && query.page > 1 && (query.page - 1) * query.pageSize >= total.value;
  return <>
    {total && <Typography.Paragraph>{t.format(query.view === "tree" ? "pathGroups" : "matchingCandidates")}: <SeoCount count={total} /></Typography.Paragraph>}
    {outOfRange && <Alert type="warning" message={t.outOfRange()} action={<Link href={adminSeoPagesHref({ ...query, page: 1 })}>{t.first()}</Link>} />}
  </>;
}

function SeoPathGroups({ query, tree }: { query: AdminSeoQuery; tree: AdminPathChildrenResult }) {
  const t = useMessages(clientAdminSeoMessages);
  const ancestors = ["/", ...query.parentPath.split("/").filter(Boolean).map((_, index, parts) => `/${parts.slice(0, index + 1).join("/")}`)];
  return <Card title={t.tree()}>
    <Flex vertical gap="middle">
      <Breadcrumb items={ancestors.map((path) => ({ key: path, title: <Link href={adminSeoPagesHref({ ...query, parentPath: path, page: 1 })}>{path}</Link> }))} />
      <Typography.Paragraph>{t.selfCandidates()}: <SeoCount count={tree.selfCount} /> · <Link className="seo-directory-help-link underline-offset-4" href={adminSeoPagesHref({ ...query, view: "list", pathPrefix: query.parentPath, page: 1 })}>{t.pagesUnderPath()}</Link></Typography.Paragraph>
      <Typography.Paragraph>{t.unmapped()}: <SeoCount count={tree.unassignedCount} /> · <Link className="seo-directory-help-link underline-offset-4" href={adminSeoPagesHref({ ...query, view: "list", pathPrefix: undefined, reasonCode: "route.unmapped", page: 1 })}>{t.viewUnmapped()}</Link></Typography.Paragraph>
      {tree.rows.length === 0 ? <Empty description={t.noPathGroups()} /> : <Tree blockNode selectable={false} treeData={tree.rows.map((node) => ({
        key: node.pathname,
        title: <Flex vertical gap="small">
          <Link href={adminSeoPagesHref({ ...query, parentPath: node.pathname, page: 1 })}>{node.pathname}</Link>
          <Typography.Text type="secondary">{t.directCandidates()}: <SeoCount count={node.directCount} /> · {t.descendantCandidates()}: <SeoCount count={node.descendantCount} /></Typography.Text>
          <Typography.Text type="secondary">{t.indexable()}: <SeoCount count={node.indexableCount} /> · {t.inSitemap()}: <SeoCount count={node.sitemapCount} /></Typography.Text>
          <Link href={adminSeoPagesHref({ ...query, view: "list", pathPrefix: node.pathname, page: 1 })}>{t.pagesUnderPath()}</Link>
        </Flex>,
      }))} />}
      <Alert type="info" message={t.treeHelp()} />
    </Flex>
  </Card>;
}

interface SeoDirectoryProps {
  query: AdminSeoQuery;
  inventory: AdminInventoryResult | null;
  tree: AdminPathChildrenResult | null;
  sources: readonly string[];
  collections: readonly string[];
  unavailableFilter: boolean;
}
