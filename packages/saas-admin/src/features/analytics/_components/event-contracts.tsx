/** @aiPurpose Browse searchable event facts and exact native required, optional and enum fields. */
"use client";
import { clientAdminAnalyticsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Collapse, Descriptions, Flex, Table, Tag, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { ANALYTICS_VALUES, type AnalyticsEventName, ANALYTICS_CUSTOM_DIMENSIONS, ANALYTICS_EVENTS, ANALYTICS_EVENT_NAMES, getAnalyticsEventCoverage } from "@xsaas/saas-server/modules/analytics/index.ts";
import { filterAnalyticsEvents } from "../presentation";

/** @aiPurpose Explain catalog declarations without claiming that producers or custom dimensions are deployed. @aiUsage Search covers every native event and its localized meaning; it never reads event payloads. */
export function EventContracts({ query, category = null, source = null, wiring = null }: EventContractsProps) {
  const t = useMessages(clientAdminAnalyticsMessages);
  const events = filterAnalyticsEvents({ query, category, source, wiring, text: (name) => {
    const definition = ANALYTICS_EVENTS[name];
    return [t.format(`eventFacts.${name}`), t.format(`categories.${definition.category}`), t.format(`sources.${definition.source}`),
      t.format(`wiring.${definition.wiring.status}`), ...definition.wiring.limitations.map((limit) => t.format(`wiringNotes.${limit}`))].join(" ");
  } });
  const coverage = getAnalyticsEventCoverage(events);
  return (
    <section aria-label={t.views.events()} className="space-y-3">
      <Alert type="info" showIcon message={t.eventDeclarations()} description={t.wiringUnverified()} />
      <Flex wrap gap="small" align="center" aria-live="polite">
        <Typography.Text strong>{t.catalogSummary({ visible: events.length, total: ANALYTICS_EVENT_NAMES.length })}</Typography.Text>
        <Tag>{t.wiring.wired()}: {coverage.wiredEvents.length}</Tag>
        <Tag color="warning">{t.wiring.product_extension()}: {coverage.extensionEvents.length}</Tag>
        <Tag>{t.keyEvent()}: {events.filter((name) => ANALYTICS_EVENTS[name].keyEvent).length}</Tag>
      </Flex>
      <Table<AnalyticsEventName> size="small" rowKey={(name) => name} dataSource={events} pagination={false} scroll={{ x: 760 }} locale={{ emptyText: t.emptyEvents() }} expandable={{
        columnTitle: <span className="sr-only">{t.sourceCoverage()}</span>,
        expandedRowRender: (name) => <EventWiringDetails name={name} />,
      }} columns={[
        { title: t.eventName(), width: 220, render: (_, name) => <EventIdentity name={name} /> },
        { title: t.meaning(), render: (_, name) => t.format(`eventFacts.${name}`) },
        { title: t.requiredFields(), width: 200, render: (_, name) => <code className="break-words">{ANALYTICS_EVENTS[name].required.join(", ") || t.none()}</code> },
        { title: t.optionalFields(), width: 180, render: (_, name) => <code className="break-words">{ANALYTICS_EVENTS[name].optional.join(", ") || t.none()}</code> },
      ]} />
      <Collapse items={[{
        key: "fields", label: t.fieldValues(), children: <>
          <Typography.Paragraph>{t.customDefinitionSetup()}</Typography.Paragraph>
          <Typography.Paragraph><code className="break-all">{ANALYTICS_CUSTOM_DIMENSIONS.join(", ")}</code></Typography.Paragraph>
          <dl className="space-y-2">{Object.entries(ANALYTICS_VALUES).map(([field, values]) => <div key={field}><dt><code>{field}</code></dt><dd className="m-0 break-words"><code>{values.join(", ")}</code></dd></div>)}</dl>
          <Typography.Paragraph type="secondary">{t.privacyFields()}</Typography.Paragraph>
        </>,
      }]} />
    </section>
  );
}

function EventIdentity({ name }: { name: AnalyticsEventName }) {
  const t = useMessages(clientAdminAnalyticsMessages);
  const definition = ANALYTICS_EVENTS[name];
  return (
    <>
      <Typography.Text code>{name}</Typography.Text>
      <div>
        <Tag>{t.format(`categories.${definition.category}`)}</Tag>
        <Tag>{t.format(`sources.${definition.source}`)}</Tag>
        <Tag color={definition.wiring.status === "product_extension" ? "warning" : "default"}>{t.format(`wiring.${definition.wiring.status}`)}</Tag>
        {definition.keyEvent && <Tag>{t.keyEvent()}</Tag>}
      </div>
    </>
  );
}

function EventWiringDetails({ name }: { name: AnalyticsEventName }) {
  const t = useMessages(clientAdminAnalyticsMessages);
  const definition = ANALYTICS_EVENTS[name];
  return (
    <Descriptions size="small" column={1} items={[
      { key: "capabilities", label: t.prerequisites(), children: definition.requiredCapabilities.map((capability) => t.format(`capabilities.${capability}`)).join(", ") || t.noCapabilities() },
      { key: "locations", label: t.sourceLocations(), children: definition.wiring.locations.length > 0 ? definition.wiring.locations.map((location) => <div key={location}><code className="break-all">{location}</code></div>) : t.noProducer() },
      { key: "limits", label: t.limitations(), children: definition.wiring.limitations.map((limit) => <div key={limit}>{t.format(`wiringNotes.${limit}`)}</div>) },
      { key: "recommended", label: t.gaRecommended(), children: definition.recommended ? t.yes() : t.no() },
    ]} />
  );
}

interface EventContractsProps {
  query: string;
  category?: string | null;
  source?: string | null;
  wiring?: string | null;
}
