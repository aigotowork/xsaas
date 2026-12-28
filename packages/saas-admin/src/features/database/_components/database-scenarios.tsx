"use client";
import { clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Button, Card, Descriptions, Empty, Form, Input, InputNumber, Select, Space, Tag, Typography } from "antd";
import { useQueryState } from "nuqs";
import { useState } from "react";

import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import type { DatabaseScenario, DatabaseScenarioResult } from "@xsaas/saas-server/modules/administration/database-inspector/contracts.ts";
import { browserHttpClient } from "@xsaas/saas-client/runtime/browser-http-client.ts";
import { databaseScenarioRequestSchema } from "@xsaas/saas-server/modules/diagnostics/schemas/database-scenario.schema.ts";

import { DatabaseScenarioResults } from "./database-scenario-results";

/** @aiPurpose Render database scenarios within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function DatabaseScenarios({ scenarios }: DatabaseScenariosProps) {
  const t = useMessages(clientAdminDatabaseMessages);
  const [scenarioId, setScenarioId] = useQueryState("scenario", { defaultValue: scenarios[0]?.id ?? "" });
  const scenario = scenarios.find((item) => item.id === scenarioId) ?? scenarios[0];

  return (
    <section aria-labelledby="database-scenarios-title">
      <Space direction="vertical" size="middle" className="w-full">
        <div>
          <Typography.Title level={2} id="database-scenarios-title">{t.scenarios()}</Typography.Title>
          <Typography.Paragraph type="secondary">{t.scenariosDescription()}</Typography.Paragraph>
        </div>
        {scenario ? (
          <>
            <Space direction="vertical" className="w-full max-w-xl">
              <label htmlFor="database-scenario-choice">{t.chooseScenario()}</label>
              <Select
                id="database-scenario-choice"
                className="w-full"
                value={scenario.id}
                options={scenarios.map((item) => ({ value: item.id, label: item.title }))}
                onChange={(value: string) => { void setScenarioId(value); }}
              />
            </Space>
            <DatabaseScenarioForm key={scenario.id} scenario={scenario} />
          </>
        ) : <Empty description={t.noScenarios()} />}
      </Space>
    </section>
  );
}

function DatabaseScenarioForm({ scenario }: { scenario: DatabaseScenario }) {
  const t = useMessages(clientAdminDatabaseMessages);
  const locale = useLocale();
  const { message } = App.useApp();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<CompletedScenario | null>(null);

  async function onFinish(values: ScenarioFormValues) {
    setPending(true);
    setError(null);
    setCompleted(null);
    try {
      const parameters = Object.fromEntries(scenario.parameters.map((parameter) => [parameter.name, values[parameter.name] ?? ""]));
      // datetime-local represents the administrator's local time; the service accepts explicit ISO instants.
      for (const parameter of scenario.parameters) {
        if (parameter.type === "datetime" && parameters[parameter.name]) {
          parameters[parameter.name] = new Date(parameters[parameter.name]).toISOString();
        }
      }
      const input = databaseScenarioRequestSchema.safeParse({ id: scenario.id, parameters });
      if (!input.success) {
        setError(t.invalidParameters());
        void message.error(t.invalidParameters());
        return;
      }
      const result = await browserHttpClient.runDatabaseScenario({ ...input.data, locale });
      setCompleted({ result, parameters });
    } catch (cause) {
      console.error("Database scenario request failed", cause);
      setError(t.queryFailed());
      void message.error(t.queryFailed());
    } finally {
      setPending(false);
    }
  }

  return (
    <Space direction="vertical" size="middle" className="w-full">
      <Card title={<Typography.Title level={3}>{scenario.title}</Typography.Title>}>
        <Typography.Paragraph type="secondary">{scenario.description}</Typography.Paragraph>
        <Descriptions column={1} size="small" items={[
          { key: "when", label: t.whenToUse(), children: scenario.whenToUse },
          { key: "rows", label: t.rowMeaning(), children: scenario.resultDescription },
          { key: "source", label: t.source(), children: <Typography.Text code className="break-all">{scenario.source}</Typography.Text> },
        ]} />
        <Space wrap className="mb-4">{scenario.tables.map((table) => <Tag key={table}><code>{table}</code></Tag>)}</Space>
        <Form<ScenarioFormValues>
          name={`database-scenario-${scenario.id}`}
          method="post"
          aria-label={scenario.title}
          layout="vertical"
          disabled={pending}
          requiredMark="optional"
          initialValues={Object.fromEntries(scenario.parameters.map((parameter) => [parameter.name, parameter.defaultValue ?? ""]))}
          onFinish={onFinish}
          onFinishFailed={() => { setError(t.invalidParameters()); setCompleted(null); }}
        >
          <fieldset disabled={pending}>
            <legend>{t.parameters()}</legend>
            {scenario.parameters.length === 0 && <Typography.Paragraph type="secondary">{t.noParameters()}</Typography.Paragraph>}
            {scenario.parameters.map((parameter) => (
              <Form.Item
                key={parameter.name}
                name={parameter.name}
                label={parameter.label}
                rules={[{ required: parameter.required, message: t.invalidParameters() }]}
                extra={<>{parameter.description}{parameter.type === "datetime" && <> {t.localTime()}</>}</>}
              >
                {parameter.type === "select" ? (
                  <Select options={[
                    ...(!parameter.required ? [{ value: "", label: t.allValues() }] : []),
                    ...(parameter.options ?? []),
                  ]} />
                ) : parameter.type === "number" ? (
                  <InputNumber<string> stringMode min={parameter.minimum?.toString()} max={parameter.maximum?.toString()} className="w-full" />
                ) : <Input type={parameter.type === "datetime" ? "datetime-local" : "text"} maxLength={parameter.maxLength} />}
              </Form.Item>
            ))}
            <Form.Item><Button type="primary" htmlType="submit" loading={pending} aria-label={t.format(pending ? "running" : "run")}>{t.format(pending ? "running" : "run")}</Button></Form.Item>
          </fieldset>
          <div aria-live="polite" role="status">{pending && <Typography.Text type="secondary">{t.running()}</Typography.Text>}</div>
          {error && <Alert type="error" showIcon message={t.queryError()} description={error} />}
        </Form>
      </Card>
      {completed && <DatabaseScenarioResults scenario={scenario} result={completed.result} parameters={completed.parameters} />}
    </Space>
  );
}

interface DatabaseScenariosProps {
  scenarios: DatabaseScenario[];
}

interface ScenarioFormValues {
  [name: string]: string | null;
}

interface CompletedScenario {
  result: DatabaseScenarioResult;
  parameters: Record<string, string>;
}
