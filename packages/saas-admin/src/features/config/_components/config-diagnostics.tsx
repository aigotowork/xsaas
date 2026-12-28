/** @aiPurpose Present safe deployment diagnostics with standard service cards and disclosure controls. */
"use client";
import { clientAdminConfigMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Card, Collapse, Descriptions, Divider, Flex, Tag, Typography } from "antd";
import { NextIcon as ChevronRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import type { ConfigDiagnostics as SafeConfigDiagnostics, ConfigVariableDiagnostic } from "@xsaas/app/config/contracts.ts";
import { useTranslations, useMessages } from "@xsaas/i18n/client.ts";
import { ExternalResourceLinks } from "@xsaas/saas-admin/features/_components/console/external-resource-links.tsx";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";

import { configVariableSection, type ConfigSection } from "../sections";
import { AdminHelpPopover } from "../../_components/console/admin-help-popover";

/** @aiPurpose Explain each deployment input in its metadata group. @aiUsage Pass the safe diagnostics DTO and current workspace section. */
export function ConfigDiagnostics({ diagnostics, section, resources }: ConfigDiagnosticsProps) {
  const t = useMessages(clientAdminConfigMessages);
  const groups = new Map<string, ConfigVariableDiagnostic[]>();
  for (const variable of diagnostics.variables) {
    if (configVariableSection(variable) === section) {
      const group = variable.definition.group;
      const variables = groups.get(group) ?? [];
      variables.push(variable);
      groups.set(group, variables);
    }
  }

  return (
    <section aria-label={t.variablesTitle()}>
      <Flex vertical gap="middle">
        <Flex wrap align="center" gap="small">
          <Typography.Text type="secondary">{t.noticeDescription()}</Typography.Text>
          <AdminHelpPopover title={t.noticeTitle()}>
            <Typography.Paragraph>{t.updateHelp()}</Typography.Paragraph>
            <Typography.Paragraph>{t.variablesDescription()}</Typography.Paragraph>
            {section === "infrastructure" && <Typography.Paragraph>{t.bindings.description()}</Typography.Paragraph>}
          </AdminHelpPopover>
        </Flex>
        {Array.from(groups, ([group, variables]) => <VariableGroup key={group} group={group} variables={variables} resources={resources.filter((resource) => resource.configurationKeys.some((name) => variables.some((variable) => variable.definition.name === name)))} />)}
      </Flex>
    </section>
  );
}

function VariableGroup({ group, variables, resources }: VariableGroupProps) {
  const t = useMessages(clientAdminConfigMessages);
  const groupKey = `groups.${group}` as GroupMessageKey;
  const title = t.format.has(groupKey) ? t.format(groupKey) : t.groups.other();
  const missing = variables.filter((variable) => variable.status === "missing").length;
  const invalid = variables.filter((variable) => variable.status === "invalid").length;

  return (
    <Card title={<Typography.Title level={3} style={{ whiteSpace: "normal", margin: 0 }}>{title}</Typography.Title>}>
      <Flex vertical gap="middle">
        {resources.length > 0 && <ExternalResourceLinks resources={resources} />}
        <Flex wrap gap="small">
          <Tag color={missing ? "error" : "default"}>{t.summary.missing( { count: missing })}</Tag>
          <Tag color={invalid ? "error" : "default"}>{t.summary.invalid( { count: invalid })}</Tag>
          <Typography.Text type="secondary">{t.summary.total( { count: variables.length })}</Typography.Text>
        </Flex>
        {variables.map((variable, index) => (
          <div key={variable.definition.name}>
            {index > 0 && <Divider />}
            <VariableDetails variable={variable} />
          </div>
        ))}
      </Flex>
    </Card>
  );
}

function VariableDetails({ variable }: { variable: ConfigVariableDiagnostic }) {
  const t = useMessages(clientAdminConfigMessages);
  const { definition, status, issues } = variable;
  const metadataName = definition.name.startsWith("STRIPE_PRICE_") ? "STRIPE_PRICE" : definition.name;
  const items = [
    { key: "source", label: t.source(), children: variableText({ name: metadataName, field: "source", t: t.format }) },
    { key: "destination", label: t.updateLocation(), children: <Flex vertical gap="small">
      {definition.destinations.map((destination) => <span key={destination}>{t.format(`destinations.${destination}`)}</span>)}
      <Typography.Text type="secondary">{t.format(`activation.${definition.activation}`)}</Typography.Text>
    </Flex> },
  ];

  return (
    <article>
      <Flex vertical gap="small">
        <Flex wrap align="center" gap="small">
          <Typography.Title level={4} style={{ overflowWrap: "anywhere", margin: 0 }}><code>{definition.name}</code></Typography.Title>
          <Tag color={status === "invalid" || status === "missing" ? "error" : "default"}>{t.format(`statuses.${status}`)}</Tag>
          {definition.sensitive && <Tag>{t.sensitive()}</Tag>}
        </Flex>
        <Typography.Text>{variableText({ name: metadataName, field: "purpose", t: t.format })}</Typography.Text>
        <Typography.Text type="secondary">{variableText({ name: metadataName, field: "requirement", t: t.format })}</Typography.Text>
        {issues.map((issue) => <Typography.Text type="danger" key={`${issue.key}:${issue.reason}`}>
          <code style={{ overflowWrap: "anywhere" }}>{issue.key}</code>{": "}{t.format(`issues.${issue.reason}`)}
        </Typography.Text>)}
        <Collapse size="small" expandIcon={({ isActive }) => (
          <ChevronRight aria-hidden="true" focusable="false" size={12} style={{ transform: isActive ? "rotate(90deg)" : undefined }} />
        )} items={[{
          key: definition.name,
          label: t.deploymentDetails(),
          children: <Descriptions column={1} size="small" items={items} />,
        }]} />
      </Flex>
    </article>
  );
}

function variableText({ name, field, t }: { name: string; field: "purpose" | "source" | "requirement"; t: ConfigTranslator }): string {
  const key = `variables.${name}.${field}` as VariableMessageKey;
  return t.has(key) ? t(key) : t(`variables.unknown.${field}`);
}

interface ConfigDiagnosticsProps {
  diagnostics: SafeConfigDiagnostics;
  section: ConfigSection;
  resources: readonly ExternalResource[];
}
interface VariableGroupProps {
  group: string;
  variables: ConfigVariableDiagnostic[];
  resources: readonly ExternalResource[];
}
type ConfigTranslator = ReturnType<typeof useTranslations<"Client.Admin.Config">>;
type VariableMessageKey = Extract<Parameters<ConfigTranslator>[0], `variables.${string}`>;
type GroupMessageKey = Extract<Parameters<ConfigTranslator>[0], `groups.${string}`>;
