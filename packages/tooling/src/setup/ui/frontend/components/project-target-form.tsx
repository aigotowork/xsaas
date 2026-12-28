/** @aiPurpose Edit and validate the nonsecret project target before inspection or handoff. */
import type { ReactNode } from "react";
import { Button, Checkbox, Collapse, Form, Input, Space, Tag, Typography } from "antd";
import { ProCard } from "@ant-design/pro-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, type Control } from "react-hook-form";
import { ArrowDownToLine, Cloud, FileSearch, Mail, Rocket } from "lucide-react";

import { setupWizardTargetSchema } from "@xsaas/saas-server/contracts/schemas/setup-wizard.schema.ts";
import type { WizardTarget } from "../../contracts.ts";
import type { MessageKey } from "../state.ts";
import type en from "../messages/en.json";
import { exportHandoff } from "./setup-results.tsx";

/** @aiPurpose Edit and validate the nonsecret setup target.
 * @aiUsage Pass target defaults and inspect/guide callbacks; RHF owns the form draft.
 */
export function ProjectTargetForm({
  copy,
  target,
  setupCommand,
  busy,
  onInspect,
  onOpenGuide,
}: {
  copy: typeof en;
  target: WizardTarget;
  setupCommand: string;
  busy: boolean;
  onInspect: (target: WizardTarget) => void;
  onOpenGuide: (path: string) => void;
}) {
  const { control, handleSubmit, getValues } = useForm<WizardTarget>({
    resolver: zodResolver(setupWizardTargetSchema),
    defaultValues: target,
  });
  return (
    <form
      className="target-form"
      method="post"
      onSubmit={(event) => {
        void handleSubmit(onInspect)(event);
      }}
    >
      <Form component={false} layout="vertical" disabled={busy}>
        <section className="target-fields">
          <ProCard
            title={<SectionTitle icon={<Rocket />} title={copy.identity} />}
            extra={<Tag bordered={false}>{copy.nonsecret}</Tag>}
            className="setup-section"
            bordered
          >
            <section className="field-grid">
              <TargetField
                name="project"
                control={control}
                copy={copy}
                hint="projectHint"
                placeholder={copy.projectExample}
              />
              <TargetField
                name="domain"
                control={control}
                copy={copy}
                hint="domainHint"
                placeholder={copy.domainExample}
              />
              <section className="wide-field">
                <TargetField
                  name="repo"
                  control={control}
                  copy={copy}
                  hint="repoHint"
                  placeholder={copy.repoExample}
                />
              </section>
            </section>
          </ProCard>
          <ProCard
            title={<SectionTitle icon={<Mail />} title={copy.people} />}
            className="setup-section"
            bordered
          >
            <section className="field-grid">
              <TargetField
                name="email"
                control={control}
                copy={copy}
                hint="emailHint"
                placeholder={copy.emailExample}
              />
              <TargetField
                name="adminEmail"
                control={control}
                copy={copy}
                hint="adminHint"
                placeholder={copy.adminEmailExample}
              />
            </section>
          </ProCard>
          <ProCard
            title={<SectionTitle icon={<Cloud />} title={copy.services} />}
            extra={
              <Button
                type="link"
                size="small"
                onClick={() =>
                  onOpenGuide("docs/getting-started/services/README.md")
                }
              >
                {copy.serviceGuide}
              </Button>
            }
            className="setup-section"
            bordered
          >
            <Controller
              name="stripe"
              control={control}
              render={({ field }) => (
                <section className="service-choice">
                  <Checkbox
                    checked={field.value}
                    onChange={(event) => field.onChange(event.target.checked)}
                  >
                    <Typography.Text strong>{copy.stripe}</Typography.Text>
                    <Typography.Paragraph type="secondary">
                      {copy.stripeHint}
                    </Typography.Paragraph>
                  </Checkbox>
                  <Tag bordered={false}>
                    {copy.stripeTestMode}
                  </Tag>
                </section>
              )}
            />
            <Collapse
              ghost
              items={[
                {
                  key: "other",
                  label: copy.otherServices,
                  children: (
                    <>
                      <Typography.Paragraph type="secondary">
                        {copy.otherServicesHint}
                      </Typography.Paragraph>
                      <Button
                        type="link"
                        onClick={() =>
                          onOpenGuide("docs/getting-started/services/google.md")
                        }
                      >
                        {copy.googleGuide}
                      </Button>
                    </>
                  ),
                },
              ]}
            />
          </ProCard>
        </section>
        <section className="stage-actions">
          <Space wrap>
            <Button
              type="primary"
              htmlType="submit"
              loading={busy}
              icon={<FileSearch />}
            >
              {copy.check}
            </Button>
            <Button
              icon={<ArrowDownToLine />}
              onClick={() => {
                void handleSubmit(() =>
                  exportHandoff({ target: getValues(), copy, setupCommand }),
                )();
              }}
            >
              {copy.export}
            </Button>
          </Space>
          <Typography.Text type="secondary">{copy.checkHint}</Typography.Text>
        </section>
      </Form>
    </form>
  );
}

function SectionTitle({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <Space className="section-title">
      {icon}
      <span>{title}</span>
    </Space>
  );
}

function TargetField({
  name,
  control,
  copy,
  hint,
  placeholder,
}: {
  name: Exclude<keyof WizardTarget, "stripe">;
  control: Control<WizardTarget>;
  copy: typeof en;
  hint: MessageKey;
  placeholder: string;
}) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Form.Item
          label={<label htmlFor={`target-${name}`}>{copy[name]}</label>}
          extra={<span id={`target-${name}-hint`}>{copy[hint]}</span>}
          validateStatus={fieldState.error ? "error" : undefined}
          help={fieldState.error ? <span id={`target-${name}-error`} className="target-field-error" role="alert">{copy["invalid-input"]}</span> : undefined}
          required
        >
          <Input
            {...field}
            id={`target-${name}`}
            placeholder={placeholder}
            maxLength={
              setupWizardTargetSchema.shape[name].maxLength ?? undefined
            }
            autoComplete="off"
            aria-invalid={Boolean(fieldState.error)}
            aria-describedby={`target-${name}-hint${fieldState.error ? ` target-${name}-error` : ""}`}
          />
        </Form.Item>
      )}
    />
  );
}
