/** @aiPurpose Show labeled one-hop catalog relationships with an equivalent accessible table. */
"use client";
import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Card, Empty, Space, Tag } from "antd";
import { ProTable } from "@ant-design/pro-components";
import type { ProColumns } from "@ant-design/pro-components";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { catalogDetailHref } from "@xsaas/saas-server/modules/administration/billing/console/catalog-navigation.ts";
import type { CatalogDetail, CatalogIdentity, CatalogRelation } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";

/** @aiPurpose Navigate incoming and outgoing references at fixed revisions. @aiUsage Include in the catalog detail context. */
export function CatalogRelations({
  detail,
  returnTo,
}: {
  detail: CatalogDetail;
  returnTo: string;
}) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  const relations = [...detail.dependents, ...detail.dependencies];
  function objectLink(identity: CatalogIdentity) {
    return (
      <Link href={catalogDetailHref({ identity, returnTo })}>
        {t.format(identity.collection)} · {identity.id}@{identity.revision}
      </Link>
    );
  }
  const columns: ProColumns<CatalogRelation>[] = [
    {
      title: t.from(),
      key: "from",
      width: "37%",
      render: (_, relation) => objectLink(relation.from),
    },
    {
      title: t.relationship(),
      key: "relationship",
      width: "26%",
      render: (_, relation) => (
        <>
          {t.format(relation.kind)}
          {relation.effectId && ` · ${relation.effectId}`}
        </>
      ),
    },
    {
      title: t.to(),
      key: "to",
      width: "37%",
      render: (_, relation) => objectLink(relation.to),
    },
  ];
  return (
    <Card title={t.relations()}>
      {relations.length === 0 ? (
        <Empty description={t.noRelations()} />
      ) : (
        <>
          <ul
            aria-label={t.relationshipMap()}
            className="mb-4 flex list-none flex-col gap-3 p-0"
          >
            {relations.map((relation, index) => (
              <li key={index}>
                <Space wrap>
                  {objectLink(relation.from)}
                  <Tag>
                    → {t.format(relation.kind)}
                    {relation.effectId && ` · ${relation.effectId}`}
                  </Tag>
                  {objectLink(relation.to)}
                </Space>
              </li>
            ))}
          </ul>
          <ProTable<CatalogRelation>
            headerTitle={t.relationshipTable()}
            cardProps={false}
            size="small"
            tableLayout="fixed"
            className="[&_td]:[overflow-wrap:anywhere] [&_th]:[overflow-wrap:anywhere]"
            rowKey={(relation, index) =>
              `${relation.from.collection}/${relation.from.id}/${relation.to.id}/${index}`
            }
            dataSource={relations}
            columns={columns}
            search={false}
            pagination={false}
            options={false}
          />
        </>
      )}
    </Card>
  );
}
