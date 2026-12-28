/** @aiPurpose Keep scenario and Run visible while editing bounded parameters in a local retained layer. */
"use client";
import { clientAdminDatabaseExplorerMessages, clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Badge, Button, Form, Input, InputNumber, Popover, Select, Tooltip, Typography } from "antd";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useMediaQuery } from "usehooks-ts";
import { CodeDataIcon, QuestionDocumentIcon } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { ChooseIcon } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { QueryRunnerProps } from "./workspace-contract";

const PARAMETER_INPUT_MAX_LENGTH = 255;

/** @aiPurpose Disclose parameters without replacing drafts or submitted snapshots. @aiUsage Only onRun starts execution; parent parameter requests reveal and focus the first field. */
export function QueryRunnerBlock({ scenarios, scenario, draft, pending, error, parametersRequest, onScenario, onDraft, onRun, onCancel }: QueryRunnerProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const [form] = Form.useForm<Record<string, string>>();
  const { inline, parametersOpen, invalid, layer, trigger, missingRequired, setInvalid, setParametersOpen, focusParameter, closeParameters, afterParametersOpenChange } = useQueryParameterDisclosure({ scenario, draft, error, parametersRequest });

  async function runWithPlan() {
    try {
      await form.validateFields();
      setInvalid(false);
      onRun("metrics-and-plan");
    } catch {
      setInvalid(true);
      setParametersOpen(true);
    }
  }

  const parameters = <QueryParameterFields scenario={scenario} inline={inline} layer={layer} onClose={closeParameters} />;

  return (
    <Form<Record<string, string>> key={scenario.id} form={form} name="database-explorer-query" method="post" layout="vertical" initialValues={draft}
      onValuesChange={(values: Record<string, string | number | null>) => {
        setInvalid(false);
        onDraft(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === null ? "" : String(value)])));
      }} onFinish={() => {
        setInvalid(false);
        onRun("metrics");
      }} onFinishFailed={() => {
        setInvalid(true);
        setParametersOpen(true);
        focusParameter();
      }} className="explorer-runner">
      <div className="explorer-scenario-control">
        <label htmlFor="explorer-scenario">{t.scenario()}</label>
        <Select id="explorer-scenario" className="explorer-scenario-select" value={scenario.id}
          options={scenarios.map((item) => ({ value: item.id, label: item.title }))} onChange={onScenario} />
      </div>
      {inline && parameters}
      <div className="explorer-run-actions">
        <QueryRunButtons pending={pending} onCancel={onCancel} onRunWithPlan={() => {
          void runWithPlan();
        }} />
        {!inline && scenario.parameters.length > 0 && <Popover open={parametersOpen} onOpenChange={setParametersOpen} trigger="click" placement="bottomRight" autoAdjustOverflow={false}
          rootClassName="explorer-parameter-popover" destroyOnHidden={false} title={t.parameters()} content={parameters}
          getPopupContainer={(element) => element.closest(".explorer-runner") ?? element}
          afterOpenChange={afterParametersOpenChange}>
          <Tooltip title={t.parameters()} trigger={["hover", "focus"]}><Button ref={trigger} aria-label={`${scenario.parameters.length} ${t.parameters()}`} aria-expanded={parametersOpen} aria-controls="explorer-parameters" danger={invalid || missingRequired}>
            <Badge count={scenario.parameters.length}><ChooseIcon className="explorer-icon" aria-hidden="true" /></Badge>
            <span className="explorer-action-label">{t.parameters()}</span>
          </Button></Tooltip>
        </Popover>}
        <Popover trigger="click" title={scenario.title} rootClassName="explorer-context-popover" content={<div className="explorer-query-context">
          <Typography.Paragraph>{scenario.description}</Typography.Paragraph>
          {pending && <Typography.Text>{t.pendingHint()}</Typography.Text>}
        </div>}><Button type="text" aria-label={t.queryContext()} icon={<QuestionDocumentIcon className="explorer-icon" aria-hidden="true" />} /></Popover>
      </div>
    </Form>
  );
}

function useQueryParameterDisclosure({ scenario, draft, error, parametersRequest }: Pick<QueryRunnerProps, "scenario" | "draft" | "error" | "parametersRequest">) {
  const wide = useMediaQuery("(min-width: 1200px)", { initializeWithValue: false });
  const inline = wide && scenario.parameters.length <= 2;
  const [parametersOpen, setParametersOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const requestFocus = useRef(false);
  const handledRequest = useRef(parametersRequest);
  const missingRequired = scenario.parameters.some((parameter) => parameter.required && !draft[parameter.name]?.trim());

  useEffect(() => {
    if (parametersRequest && handledRequest.current !== parametersRequest) {
      handledRequest.current = parametersRequest;
      requestFocus.current = true;
      if (inline) {
        focusParameter();
      } else {
        setParametersOpen(true);
      }
    }
  }, [parametersRequest, inline]);

  useEffect(() => {
    if (error) {
      setInvalid(true);
      setParametersOpen(true);
    }
  }, [error]);

  function focusParameter() {
    layer.current?.querySelector<HTMLElement>("input, [role=combobox]")?.focus({ preventScroll: true });
  }

  function closeParameters() {
    setParametersOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function afterParametersOpenChange(open: boolean) {
    if (open && (invalid || requestFocus.current)) {
      focusParameter();
      requestFocus.current = false;
    }
  }

  return { inline, parametersOpen, invalid, layer, trigger, missingRequired, setInvalid, setParametersOpen, focusParameter, closeParameters, afterParametersOpenChange };
}

function QueryRunButtons({ pending, onCancel, onRunWithPlan }: { pending: boolean; onCancel: () => void; onRunWithPlan: () => void }) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  return <>
    <Button className="explorer-run-primary" aria-label={t.format(pending ? "running" : "run")} type="primary" htmlType="submit" loading={pending} disabled={pending}>{t.format(pending ? "running" : "run")}</Button>
    {pending ? <Button onClick={onCancel}>{t.stopWaiting()}</Button> : <Tooltip title={t.runWithPlan()} trigger={["hover", "focus"]}>
      <Button aria-label={t.runWithPlan()} icon={<CodeDataIcon className="explorer-icon" aria-hidden="true" />} onClick={onRunWithPlan}><span className="explorer-action-label">{t.runWithPlan()}</span></Button>
    </Tooltip>}
  </>;
}

function QueryParameterFields({ scenario, inline, layer, onClose }: {
  scenario: QueryRunnerProps["scenario"]; inline: boolean; layer: RefObject<HTMLDivElement | null>; onClose: () => void;
}) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const common = useMessages(clientAdminDatabaseMessages);
  return <div ref={layer} id="explorer-parameters" className="explorer-parameter-fields" data-inline={inline} role={inline ? undefined : "dialog"} aria-label={t.parameters()}
    onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    }}>
    <div className="explorer-parameters">
      {scenario.parameters.map((parameter) => <Form.Item key={parameter.name} name={parameter.name} label={parameter.label} tooltip={parameter.description}
        rules={[{ required: parameter.required, message: common.invalidParameters() }]}>
        {parameter.type === "select" ? <Select aria-label={parameter.label} options={[
          ...(!parameter.required ? [{ value: "", label: common.allValues() }] : []), ...(parameter.options ?? []),
        ]} /> : parameter.type === "number" ? <InputNumber<string> aria-label={parameter.label} stringMode min={parameter.minimum?.toString()} max={parameter.maximum?.toString()} />
          : <Input aria-label={parameter.label} type={parameter.type === "datetime" ? "datetime-local" : "text"} maxLength={parameter.maxLength ?? PARAMETER_INPUT_MAX_LENGTH} />}
      </Form.Item>)}
    </div>
    {!inline && <Button onClick={onClose}>{t.closePanel()}</Button>}
  </div>;
}
