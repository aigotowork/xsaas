/** @aiPurpose Separate safe configuration readiness, local delivery facts and resolver-owned Property access. */
"use client";
import { clientAdminAnalyticsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Collapse, Descriptions, Flex, Tag, Typography } from "antd";
import { ExternalResourceLinks } from "@xsaas/saas-admin/features/_components/console/external-resource-links.tsx";
import type { AnalyticsConfigurationSummary } from "@xsaas/app/config/contracts.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { type AnalyticsDeliveryStatus, ANALYTICS_DELIVERY_STATES, ANALYTICS_CUSTOM_DIMENSIONS, ANALYTICS_EVENTS, ANALYTICS_EVENT_NAMES, getAnalyticsEventCoverage } from "@xsaas/saas-server/modules/analytics/index.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";

/** @aiPurpose Render evidence-based local status without making a remote health claim. @aiUsage Pass the authorized server summary and analytics-only external resource DTOs. */
export function AnalyticsStatus({ configuration, delivery, resources }: AnalyticsStatusProps) {
  const t = useMessages(clientAdminAnalyticsMessages);
  return (
    <section aria-label={t.configuration()} className="space-y-3">
      <Flex wrap gap="middle" align="center" justify="space-between">
        <Flex wrap gap="small" align="center">
          <Typography.Text strong>{t.configuration()}</Typography.Text>
          <Tag color={configuration.state === "incomplete" ? "warning" : "default"}>{t.format(`states.${configuration.state}`)}</Tag>
          <Link href="/admin/config?section=integrations">{t.openConfiguration()}</Link>
        </Flex>
        <ExternalResourceLinks resources={resources} />
      </Flex>
      <details>
        <summary className="cursor-pointer">{configuration.missingKeys.length > 0 ? t.missingConfiguration() : t.limitations()}</summary>
        {configuration.missingKeys.length > 0 && <Typography.Paragraph className="m-0 break-all"><code>{configuration.missingKeys.join(", ")}</code></Typography.Paragraph>}
        <Typography.Paragraph type="secondary">{t.observationLimit()}</Typography.Paragraph>
      </details>
      <Collapse size="small" items={[
        { key: "setup", label: t.setupGuide(), children: <AnalyticsSetup /> },
        { key: "delivery", label: <Flex wrap gap="small"><span>{t.localDelivery()}</span><Tag>{delivery.available ? t.deliverySnapshot() : t.deliveryNotAvailable()}</Tag>{delivery.available && <span>{t.deliverySummary( { pending: delivery.counts.pending, retry: delivery.counts.retry, unknown: delivery.counts.unknown })}</span>}</Flex>, children: <>
        <Descriptions size="small" column={{ xs: 1, sm: 2 }} items={[
          { key: "browser", label: t.browserConfigured(), children: configuration.browserEnabled ? t.yes() : t.no() },
          { key: "server", label: t.serverConfigured(), children: configuration.serverEnabled ? t.yes() : t.no() },
        ]} />
        {delivery.available ? <Descriptions size="small" column={{ xs: 1, sm: 3 }} items={ANALYTICS_DELIVERY_STATES.map((state) => ({ key: state, label: t.format(`deliveryStates.${state}`), children: delivery.counts[state] }))} /> : <Typography.Paragraph>{t.deliveryUnavailable()}</Typography.Paragraph>}
        <Typography.Paragraph type="secondary">{t.deliveryLimit()}</Typography.Paragraph>
        <Link href="/admin/jobs">{t.openJobs()}</Link>
      </> }]} />
    </section>
  );
}

function AnalyticsSetup() {
  const t = useMessages(clientAdminAnalyticsMessages);
  const keyEvents = ANALYTICS_EVENT_NAMES.filter((name) => ANALYTICS_EVENTS[name].keyEvent);
  const { extensionEvents } = getAnalyticsEventCoverage(ANALYTICS_EVENT_NAMES);
  return (
    <div className="space-y-3">
      <Typography.Paragraph>{t.setupProperty()}</Typography.Paragraph>
      <Descriptions size="small" bordered column={1} items={[
        { key: "switch", label: <code>FEATURE_ANALYTICS_ENABLED</code>, children: t.setupSwitch() },
        { key: "measurement", label: <code>GOOGLE_ANALYTICS_MEASUREMENT_ID</code>, children: t.setupMeasurement() },
        { key: "property", label: <code>GOOGLE_ANALYTICS_PROPERTY_ID</code>, children: t.setupPropertyId() },
        { key: "secret", label: <code>GOOGLE_ANALYTICS_API_SECRET</code>, children: t.setupSecret() },
      ]} />
      <ol className="space-y-2 ps-5">
        <li>{t.setupEnhancedMeasurement()}</li>
        <li>{t.customDefinitionSetup()} <code className="break-all">{ANALYTICS_CUSTOM_DIMENSIONS.join(", ")}</code></li>
        <li>{t.setupKeyEvents()} <code>{keyEvents.join(", ")}</code></li>
        <li>{t.setupProductScope()} <code>{extensionEvents.join(", ")}</code></li>
        <li>{t.setupObservation()}</li>
      </ol>
      <Flex wrap gap="middle">
        <Link href="/admin/config?section=integrations">{t.openConfiguration()}</Link>
        <Link href="/admin/resources">{t.openResources()}</Link>
      </Flex>
    </div>
  );
}

interface AnalyticsStatusProps {
  configuration: AnalyticsConfigurationSummary;
  delivery: AnalyticsDeliveryStatus["delivery"];
  resources: readonly ExternalResource[];
}
