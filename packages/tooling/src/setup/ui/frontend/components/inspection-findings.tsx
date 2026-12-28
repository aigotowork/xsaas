import { Alert, Button, Collapse, List, Space, Tag, Typography } from "antd";
import { CircleAlert, Info, Settings2, TerminalSquare, WandSparkles } from "lucide-react";

import { formatSetupFinding, type SetupFinding, type SetupLocale, type SetupReport } from "../../../report.ts";
import en from "../messages/en.json";
import type { PreparationActionId } from "../../preparation-contracts.ts";

export function InspectionFindings({ report, locale, copy, busy, onOpenSettings, onOpenCommands }: {
  report?: SetupReport;
  locale: SetupLocale;
  copy: typeof en;
  busy: boolean;
  onOpenSettings: () => void;
  onOpenCommands: (action?: PreparationActionId) => void;
}) {
  if (!report) {
    return <Alert type="info" showIcon message={busy ? copy.waiting : copy.reportUnavailable} />;
  }
  const groups = [
    { key: "manual", title: copy.manualActions, Icon: CircleAlert },
    { key: "automatic", title: copy.automaticActions, Icon: WandSparkles },
    { key: "notice", title: copy.notices, Icon: Info },
  ] as const;
  return (
    <Collapse
      className="inspection-findings"
      defaultActiveKey={["manual", "automatic"]}
      items={groups.map(({ key, title, Icon }) => {
        const findings = report.findings.filter((finding) => finding.kind === key);
        return {
          key,
          label: <Space><Icon /><Typography.Text>{title}</Typography.Text><Tag>{findings.length}</Tag></Space>,
          children: findings.length === 0
            ? <Typography.Text type="secondary">{copy.noActions}</Typography.Text>
            : <List
                size="small"
                dataSource={findings}
                renderItem={(finding) => (
                  <List.Item key={finding.id} className="inspection-finding">
                    <Typography.Paragraph>{formatSetupFinding({ finding, locale })}</Typography.Paragraph>
                    <FindingAction
                      finding={finding}
                      copy={copy}
                      busy={busy}
                      onOpenSettings={onOpenSettings}
                      onOpenCommands={onOpenCommands}
                    />
                  </List.Item>
                )}
              />,
        };
      })}
    />
  );
}

function FindingAction({ finding, copy, busy, onOpenSettings, onOpenCommands }: {
  finding: SetupFinding;
  copy: typeof en;
  busy: boolean;
  onOpenSettings: () => void;
  onOpenCommands: (action?: PreparationActionId) => void;
}) {
  if (finding.status === "complete") {
    return <Tag color="success">{copy.completed}</Tag>;
  }
  if (finding.kind === "automatic") {
    return <Tag>{copy.automaticActionHint}</Tag>;
  }
  if (["cloudflare.auth", "github.access", "stripe.login"].includes(finding.code)) {
    return <Button size="small" icon={<TerminalSquare />} disabled={busy} onClick={() => onOpenCommands(finding.code === "github.access" ? "github-login" : finding.code === "cloudflare.auth" ? "wrangler-login" : undefined)}>{copy.openCommands}</Button>;
  }
  if (finding.code === "google.network") {
    return <Space wrap>
      <Button size="small" icon={<Settings2 />} disabled={busy} onClick={onOpenSettings}>{copy.openSettings}</Button>
      <Button size="small" icon={<TerminalSquare />} disabled={busy} onClick={() => onOpenCommands("google-connectivity")}>{copy.testConnection}</Button>
    </Space>;
  }
  if (["google.credentials", "github.token", "stripe.key", "stripe.webhook", "analytics.measurement", "analytics.secret", "turnstile.secret"].includes(finding.code)) {
    return <Button size="small" icon={<Settings2 />} disabled={busy} onClick={onOpenSettings}>{copy.openSettings}</Button>;
  }
  return null;
}
