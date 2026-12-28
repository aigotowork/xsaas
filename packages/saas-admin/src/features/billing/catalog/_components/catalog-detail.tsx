/** @aiPurpose Connect a fixed version's explanation, rules, relationships and safe draft preparation. */
"use client";
import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Collapse, Space, Tag, Typography } from "antd";
import { ProDescriptions } from "@ant-design/pro-components";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { CatalogDetailView } from "@xsaas/saas-server/modules/administration/billing/console/catalog-contracts.ts";
import { catalogDetailHref } from "@xsaas/saas-server/modules/administration/billing/console/catalog-navigation.ts";
import { CatalogRules } from "./catalog-rules";
import { CatalogRelations } from "./catalog-relations";
import { CatalogReadiness } from "./catalog-readiness";

/** @aiPurpose Inspect the published subject and return to its collection. @aiUsage Server detail route supplies a live-admin view. */
export function CatalogDetail({
  detail,
  returnTo,
  locale,
}: {
  detail: CatalogDetailView;
  returnTo: string;
  locale: string;
}) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  const { entry } = detail;
  const editorQuery = new URLSearchParams({
    collection: entry.collection,
    id: entry.id,
    revision: String(entry.revision),
    returnTo,
  });
  return (
    <>
      <Space wrap>
        <Link href={returnTo}>{t.backToResults()}</Link>
        <Link href={`/admin/billing/catalog/editor?${editorQuery}`}>
          {t.prepareRevision()}
        </Link>
        <Link
          href={`/admin/billing/catalog/bindings?${new URLSearchParams({ returnTo })}`}
        >
          {t.bindings()}
        </Link>
      </Space>
      <Card title={entry.content?.summary ?? t.missingContent()}>
        {!entry.content && (
          <Alert showIcon type="info" message={t.contentFallback()} />
        )}
        {entry.content && (
          <>
            <Typography.Paragraph>
              {entry.content.description}
            </Typography.Paragraph>
            <ul>
              {entry.content.usageNotes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </>
        )}
        <ProDescriptions bordered column={{ xs: 1, sm: 2 }}>
          <ProDescriptions.Item label={t.identity()} copyable>
            {entry.id}@{entry.revision}
          </ProDescriptions.Item>
          <ProDescriptions.Item label={t.collection()}>
            {t.format(entry.collection)}
          </ProDescriptions.Item>
          <ProDescriptions.Item label={t.revisions()}>
            <Space wrap>
              {detail.revisions.map((revision) => (
                <Link
                  key={revision.revision}
                  href={catalogDetailHref({ identity: revision, returnTo })}
                >
                  {revision.revision}
                </Link>
              ))}
            </Space>
          </ProDescriptions.Item>
          {entry.collection === "products" && (
            <ProDescriptions.Item label={t.sales()}>
              <Tag>
                {t.format(entry.saleIds.length > 0 ? "offered" : "not_offered")}
              </Tag>
              {entry.saleIds.join(", ")}
            </ProDescriptions.Item>
          )}
        </ProDescriptions>
      </Card>
      <CatalogRules
        definition={entry.definition}
        related={detail.related}
        returnTo={returnTo}
        locale={locale}
      />
      {detail.readiness && (
        <Card title={t.readiness()}>
          <CatalogReadiness readiness={detail.readiness} />
        </Card>
      )}
      <CatalogRelations detail={detail} returnTo={returnTo} />
      <Collapse
        items={[
          {
            key: "json",
            label: t.rawJson(),
            children: (
              <pre className="overflow-auto" tabIndex={0}>
                {JSON.stringify(entry.definition, null, 2)}
              </pre>
            ),
          },
        ]}
      />
    </>
  );
}
