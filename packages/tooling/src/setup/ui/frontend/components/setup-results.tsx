/** @aiPurpose Present setup results, reviewed apply controls and nonsecret handoff exports. */
import { useState } from "react";
import { Alert, Button, Checkbox, Collapse, Descriptions, Form, Input, List, Space, Spin, Tag, Typography } from "antd";
import { ProCard } from "@ant-design/pro-components";
import { ArrowDownToLine, ArrowRight, CheckCheck, FileSearch } from "lucide-react";

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/policy/password.ts";
import type { SetupLocale } from "../../../report.ts";
import type { WizardJob, WizardTarget } from "../../contracts.ts";
import type { PreparationActionId } from "../../preparation-contracts.ts";
import type { MessageKey } from "../state.ts";
import type en from "../messages/en.json";
import { AdministratorAccess } from "./administrator-access.tsx";
import { InspectionFindings } from "./inspection-findings.tsx";

/** @aiPurpose Present results and retain review confirmation and private password input.
 * @aiUsage Key by job id; callbacks execute the parent-owned apply, recheck and disclosure flows.
 */
export function OperationReport({
  copy,
  setupCommand,
  locale,
  job,
  siteUrl,
  hasAdminPassword,
  busy,
  canApply,
  onOpenSettings,
  onOpenCommands,
  onEdit,
  onApply,
  onRecheck,
  onOpenGuide,
}: OperationReportProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [password, setPassword] = useState("");
  const review =
    job.action === "check" && ["ready", "incomplete"].includes(job.state);
  return (
    <Space direction="vertical" size="middle" className="report-stack" data-setup-job={job.id}>
      <OperationDetails
        copy={copy} locale={locale} job={job} siteUrl={siteUrl} busy={busy}
        onOpenSettings={onOpenSettings} onOpenCommands={onOpenCommands} onOpenGuide={onOpenGuide}
      />
      {review && <ReviewPlan copy={copy} job={job} hasAdminPassword={hasAdminPassword} busy={busy} canApply={canApply} confirmed={confirmed} password={password} onPasswordChange={setPassword} onConfirmedChange={setConfirmed} onApply={() => {
        const supplied = password;
        setPassword("");
        setConfirmed(false);
        onApply(supplied);
      }} />}
      {!review && job.state !== "running" && (
        <ProCard title={copy.next} bordered className="setup-section">
          <Typography.Paragraph type="secondary">
            {copy.nextHint}
          </Typography.Paragraph>
          <Button
            type="link"
            onClick={() => onOpenGuide("docs/getting-started/production.md")}
          >
            {copy.productionGuide}
          </Button>
        </ProCard>
      )}
      <OperationActions copy={copy} setupCommand={setupCommand} job={job} busy={busy} onEdit={onEdit} onRecheck={onRecheck} />
    </Space>
  );
}

function OperationDetails({ copy, locale, job, siteUrl, busy, onOpenSettings, onOpenCommands, onOpenGuide }: Pick<OperationReportProps, "copy" | "locale" | "job" | "siteUrl" | "busy" | "onOpenSettings" | "onOpenCommands" | "onOpenGuide">) {
  return (
    <ProCard
      title={copy.report}
      extra={
        <Tag bordered={false}>
          {job.action === "check" ? copy.checkAction : copy.applyAction}
          {job.code === undefined ? "" : ` · ${job.code}`}
        </Tag>
      }
      bordered
      className="setup-section"
    >
      <OperationStatus job={job} copy={copy} />
      <Descriptions
        size="small"
        column={{ xs: 1, sm: 2, md: 2, lg: 2, xl: 2, xxl: 2 }}
        className="target-summary"
        items={["project", "domain", "repo", "email", "adminEmail"].map(
          (key) => ({
            key,
            label: copy[key as MessageKey],
            children: job.target[key as keyof WizardTarget],
          }),
        )}
      />
      <InspectionFindings
        report={job.report}
        locale={locale}
        copy={copy}
        busy={busy}
        onOpenSettings={onOpenSettings}
        onOpenCommands={onOpenCommands}
      />
      <AdministratorAccess
        inspection={job.report?.administrator}
        siteUrl={siteUrl}
        locale={locale}
        onOpenGuide={onOpenGuide}
      />
      <Collapse
        items={[
          {
            key: "log",
            label: copy.technicalLog,
            children: (
              <pre className="operation-log" tabIndex={0}>
                {job.output || copy.waiting}
              </pre>
            ),
          },
        ]}
      />
    </ProCard>
  );
}

function OperationActions({ copy, setupCommand, job, busy, onEdit, onRecheck }: Pick<OperationReportProps, "copy" | "setupCommand" | "job" | "busy" | "onEdit" | "onRecheck">) {
  return (
    <Space wrap>
      <Button onClick={onEdit} disabled={busy}>
        {copy.edit}
      </Button>
      {!busy && (
        <Button icon={<FileSearch />} onClick={onRecheck}>
          {copy.check}
        </Button>
      )}
      <Button
        disabled={busy}
        icon={<ArrowDownToLine />}
        onClick={() => exportHandoff({ target: job.target, copy, job, setupCommand })}
      >
        {copy.export}
      </Button>
    </Space>
  );
}

function OperationStatus({ job, copy }: Pick<OperationReportProps, "job" | "copy">) {
  const stateTitle = copy[`${job.action}-${job.state}`];
  return (
    job.state === "running" ? (
      <Alert
        type="info"
        showIcon
        icon={<Spin size="small" />}
        message={<span role="status">{stateTitle}</span>}
        description={copy.runningHint}
      />
    ) : (
      <Alert
        className="operation-result"
        showIcon
        type={
          job.state === "ready"
            ? "success"
            : job.state === "incomplete"
              ? "warning"
              : "error"
        }
        message={<span role="status">{stateTitle}</span>}
        description={copy[`${job.state}Hint`]}
      />
    )
  );
}

function ReviewPlan({ copy, job, hasAdminPassword, busy, canApply, confirmed, password, onPasswordChange, onConfirmedChange, onApply }: ReviewPlanProps) {
  const passwordRequired = job.report?.administrator?.needsPassword === true && !hasAdminPassword;
  const passwordInvalid = password
    ? password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH
    : passwordRequired;
  return (
    <ProCard title={copy.plan} bordered className="setup-section">
      <Typography.Paragraph type="secondary">
        {copy.planHint}
      </Typography.Paragraph>
      <List
        size="small"
        dataSource={[
          copy.effectResources,
          copy.effectConfig,
          copy.effectAdmin,
        ]}
        renderItem={(effect) => (
          <List.Item>
            <CheckCheck />
            <Typography.Text>{effect}</Typography.Text>
          </List.Item>
        )}
      />
      <Alert
        className="sender-preview"
        type="info"
        showIcon
        message={`${copy.emailService}: no-reply@notifications.${job.target.domain}`}
        description={`${job.target.project} → ${job.target.email}`}
      />
      {!canApply && <Alert type="warning" showIcon message={copy.stalePlan} />}
      {job.report?.administrator?.status === "create" && <Form layout="vertical">
        <Form.Item
          label={copy.password}
          required={passwordRequired}
          htmlFor="setup-admin-password"
          extra={`${copy.passwordHint} ${copy.passwordRequirement.replace("{min}", String(PASSWORD_MIN_LENGTH)).replace("{max}", String(PASSWORD_MAX_LENGTH))}`}
        >
          <Input.Password
            id="setup-admin-password"
            value={password}
            maxLength={PASSWORD_MAX_LENGTH}
            autoComplete="new-password"
            onChange={(event) => onPasswordChange(event.target.value)}
          />
        </Form.Item>
      </Form>}
      <Checkbox
        checked={confirmed}
        onChange={(event) => onConfirmedChange(event.target.checked)}
      >
        {copy.confirm}
      </Checkbox>
      <section className="review-actions">
        <Button
          type="primary"
          loading={busy}
          disabled={!confirmed || busy || !canApply || passwordInvalid}
          icon={<ArrowRight />}
          onClick={onApply}
        >
          {copy.apply}
        </Button>
      </section>
    </ProCard>
  );
}

/** @aiPurpose Download the nonsecret target and next commands as a Markdown handoff.
 * @aiUsage Call from a user action; job status is optional and credentials are never accepted.
 */
export function exportHandoff({
  target,
  copy,
  job,
  setupCommand,
}: {
  target: WizardTarget;
  copy: typeof en;
  job?: WizardJob;
  setupCommand: string;
}) {
  const command = [
    setupCommand,
    ...Object.entries(target)
      .filter(([key]) => key !== "stripe")
      .flatMap(([key, value]) => [
        `--${key === "adminEmail" ? "admin-email" : key}`,
        `'${String(value).replaceAll("'", "'\\''")}'`,
      ]),
    target.stripe ? "--stripe" : "--no-stripe",
  ].join(" ");
  const text = `# ${copy.handoff}\n\n${copy.handoffHint}\n\n${Object.entries(
    target,
  )
    .map(([key, value]) => `- ${copy[key as MessageKey]}: ${String(value)}`)
    .join(
      "\n",
    )}\n\n\`\`\`sh\n${command} --check\n${command}\n${command} --check\n\`\`\`\n\n${copy.handoffStatus}: ${job ? `${job.action} / ${job.state}` : copy.notRun}\n\n${copy.handoffNext}\n`;
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/markdown;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "project-initialization.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface OperationReportProps {
  copy: typeof en;
  setupCommand: string;
  locale: SetupLocale;
  job: WizardJob;
  siteUrl?: string;
  hasAdminPassword: boolean;
  busy: boolean;
  canApply: boolean;
  onOpenSettings: () => void;
  onOpenCommands: (action?: PreparationActionId) => void;
  onEdit: () => void;
  onApply: (password: string) => void;
  onRecheck: () => void;
  onOpenGuide: (path: string) => void;
}
interface ReviewPlanProps extends Pick<OperationReportProps, "copy" | "job" | "hasAdminPassword" | "busy" | "canApply"> {
  confirmed: boolean;
  password: string;
  onPasswordChange: (value: string) => void;
  onConfirmedChange: (value: boolean) => void;
  onApply: () => void;
}
