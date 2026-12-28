/** @aiPurpose Present operational states and bounded audit history with Ant Design descriptions and tables. */
"use client";
import { clientAdminConfigMessages, clientAdminCustomerApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Col, Descriptions, Flex, Row, Table, Tag, Typography, type TableColumnsType } from "antd";
import { FEATURE_KEYS, FEATURE_OVERRIDE_HISTORY_LIMIT, type FeatureOverrideChange, type RuntimeFeatures } from "@xsaas/app/config/features/contracts.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { DEFAULT_TIME_ZONE } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

import { FeatureOverrideForm } from "./feature-override-form";

/** @aiPurpose Distinguish persisted intent, readiness and enablement with a traceable audit table. @aiUsage Supply safe runtime states and the domain-bounded history from the authorized route. */
export function FeatureSwitches({ features, history }: FeatureSwitchesProps) {
  const t = useMessages(clientAdminConfigMessages);
  const keysT = useMessages(clientAdminCustomerApiKeysMessages);
  const locale = useLocale();
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: DEFAULT_TIME_ZONE });
  const columns: TableColumnsType<FeatureOverrideChange> = [
    { key: "feature", title: t.switches.historyFeature(), width: 180, render: (_, change) => t.format(`switches.features.${change.key}.title`) },
    { dataIndex: "revision", title: t.switches.revision(), width: 90 },
    { key: "change", title: t.switches.historyChange(), width: 230, render: (_, change) => t.switches.changed( {
      previous: t.format(change.previousValue === null ? "switches.inherit" : change.previousValue ? "switches.on" : "switches.off"),
      next: t.format(change.value === null ? "switches.inherit" : change.value ? "switches.on" : "switches.off"),
    }) },
    { dataIndex: "actorId", title: t.switches.historyActor(), width: 180 },
    { dataIndex: "changedAt", title: t.switches.historyTime(), width: 180, render: (value: string) => <time dateTime={value}>{dateTime.format(new Date(value))}</time> },
    { dataIndex: "reason", title: t.switches.reason(), width: 280, render: (value: string) => <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{value}</span> },
  ];

  return (
    <section aria-labelledby="config-switches">
      <Flex vertical gap="middle">
        <div>
          <Typography.Title id="config-switches" level={2}>{t.featuresTitle()}</Typography.Title>
          <Typography.Paragraph type="secondary">{t.featuresDescription()}</Typography.Paragraph>
        </div>
        <Alert type="info" showIcon message={t.switches.timingTitle()} description={t.switches.timing()} />
        <Row gutter={[16, 16]}>
          {FEATURE_KEYS.map((key) => {
            const feature = features[key];
            const items = [
              { key: "default", label: t.switches.default(), children: t.format(feature.defaultValue ? "switches.on" : "switches.off") },
              { key: "source", label: t.switches.source(), children: t.format(feature.overrideValue === null ? "switches.deploymentSource" : "switches.databaseSource") },
              { key: "override", label: t.switches.override(), children: t.format(feature.overrideValue === null ? "switches.inherit" : feature.overrideValue ? "switches.on" : "switches.off") },
              { key: "requested", label: t.switches.requested(), children: t.format(feature.requested ? "switches.on" : "switches.off") },
              { key: "configured", label: t.readiness(), children: <Tag color={feature.configured ? "success" : "warning"}>{t.format(feature.configured ? "configured" : "notReady")}</Tag> },
              { key: "enabled", label: t.activationState(), children: <Tag color={feature.enabled ? "success" : "default"}>{t.format(feature.enabled ? "enabled" : "disabled")}</Tag> },
              { key: "revision", label: t.switches.revision(), children: feature.revision },
            ];
            return (
              <Col key={key} xs={24} xl={12} style={{ minWidth: 0 }}>
                <Card role="region" aria-label={t.format(`switches.features.${key}.title`)} extra={key === "apiKeys" ? <Link href="/admin/api-keys">{keysT.title()}</Link> : undefined}
                  title={<Typography.Title level={3} style={{ whiteSpace: "normal", margin: 0 }}>{t.format(`switches.features.${key}.title`)}</Typography.Title>}>
                  <Flex vertical gap="middle">
                    <Typography.Paragraph type="secondary">{t.format(`switches.features.${key}.effect`)}</Typography.Paragraph>
                    <Descriptions column={1} size="small" items={items} />
                    {!feature.configured && <Alert type="warning" showIcon message={t.switches.notReadyHelp()} />}
                    {feature.updatedAt && <Typography.Text type="secondary" style={{ overflowWrap: "anywhere" }}>
                      {t.switches.updated( { actor: feature.updatedByUserId ?? "", date: dateTime.format(new Date(feature.updatedAt)) })}
                    </Typography.Text>}
                    <FeatureOverrideForm key={`${key}:${feature.revision}`} feature={feature} />
                  </Flex>
                </Card>
              </Col>
            );
          })}
        </Row>
        <Card title={<Typography.Title level={2} style={{ whiteSpace: "normal", margin: 0 }}>{t.switches.historyTitle()}</Typography.Title>}>
          <Typography.Paragraph type="secondary">{t.switches.historyDescription( { count: FEATURE_OVERRIDE_HISTORY_LIMIT })}</Typography.Paragraph>
          <Table<FeatureOverrideChange> aria-label={t.switches.historyTitle()} rowKey={(change) => `${change.key}:${change.revision}`}
            columns={columns} dataSource={history} pagination={false} size="small" scroll={{ x: 1140 }} locale={{ emptyText: t.switches.noHistory() }}
            onRow={() => ({ style: { overflowWrap: "anywhere" } })} />
        </Card>
      </Flex>
    </section>
  );
}

interface FeatureSwitchesProps {
  features: RuntimeFeatures;
  history: FeatureOverrideChange[];
}
