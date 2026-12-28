import { Alert, Button, Collapse, Space, Typography } from "antd";
import { ExternalLink, KeyRound } from "lucide-react";

import type { AdministratorInspection } from "../../../admin-model.ts";
import { getAdministratorRecovery } from "../../../admin-recovery.ts";
import en from "./administrator-access.en.json";
import es from "./administrator-access.es.json";
import zh from "./administrator-access.zh.json";

const COPIES = { en, es, zh };

/** Present a safe inspection and continue recovery through the deployed application's native flow. */
export function AdministratorAccess({ inspection, siteUrl, locale, onOpenGuide }: {
  inspection?: Pick<AdministratorInspection, "status" | "code">;
  siteUrl?: string;
  locale: keyof typeof COPIES;
  onOpenGuide: (path: string) => void;
}) {
  const copy = COPIES[locale];
  const status = inspection?.status ?? "unknown";
  const code = inspection?.code ?? "inspection-failed";
  const recovery = getAdministratorRecovery({ siteUrl, locale });
  return (
    <Space direction="vertical" className="report-stack">
      <Typography.Title level={5}><KeyRound /> {copy.title}</Typography.Title>
      <Alert
        showIcon
        type={status === "ready" ? "success" : status === "unknown" || status === "blocked" ? "warning" : "info"}
        message={copy.status[status]}
        description={<><Typography.Paragraph>{copy.diagnostics[code]}</Typography.Paragraph><Typography.Text code>{code}</Typography.Text></>}
      />
      {!recovery && <Alert type="info" showIcon message={copy.missingSite} />}
      <Space wrap>
        <Button href={recovery?.signInUrl} disabled={!recovery} target="_blank" rel="noopener noreferrer" icon={<ExternalLink />}>{copy.signIn}</Button>
        <Button href={recovery?.forgotPasswordUrl} disabled={!recovery} target="_blank" rel="noopener noreferrer" icon={<ExternalLink />}>{copy.forgotPassword}</Button>
        <Button type="link" onClick={() => onOpenGuide("docs/setup.md#administrator-diagnosis-and-recovery")}>{copy.guide}</Button>
      </Space>
      <Collapse items={[{
        key: "recovery",
        label: copy.recoveryDetails,
        children: <>
          <Typography.Paragraph>{copy.recovery}</Typography.Paragraph>
          <Typography.Paragraph type="secondary">{copy.mailbox}</Typography.Paragraph>
          <Typography.Paragraph type="secondary">{copy.delivery}</Typography.Paragraph>
          {recovery && <Typography.Text type="secondary" copyable>{recovery.forgotPasswordUrl}</Typography.Text>}
        </>,
      }]} />
    </Space>
  );
}
