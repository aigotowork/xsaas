/** @aiPurpose Present wizard navigation, workspace controls and preparation context. */
import { Badge, Button, Divider, List, Select, Skeleton, Space, Steps, Tag, Tooltip, Typography } from "antd";
import { ArrowUpRight, BookOpen, CheckCheck, Cloud, Code2, CreditCard, FileSearch, GitBranch, KeyRound, ListChecks, Mail, Rocket, Settings2, ShieldCheck, TerminalSquare } from "lucide-react";

import type { SetupLocale } from "../../../report.ts";
import type { WizardContext } from "../../contracts.ts";
import type { MessageKey } from "../state.ts";
import type en from "../messages/en.json";

const TUTORIALS = [
  {
    id: "cloudflare",
    title: "Cloudflare",
    hint: "cloudflareHint",
    Icon: Cloud,
  },
  { id: "github", title: "GitHub", hint: "githubHint", Icon: GitBranch },
  { id: "google", title: "Google", hint: "googleHint", Icon: KeyRound },
  {
    id: "stripe",
    title: "Stripe",
    hint: "stripeTutorialHint",
    Icon: CreditCard,
  },
  { id: "email", title: "emailService", hint: "emailServiceHint", Icon: Mail },
] as const;

const STEP_ICONS = [Rocket, FileSearch, ListChecks, CheckCheck];

/** @aiPurpose Present workspace identity, locale and operator controls.
 * @aiUsage Pass parent-owned callbacks and busy state; disclosure remains in WizardApp.
 */
export function WorkspaceHeader({
  copy,
  locale,
  onLocaleChange,
  onPrepare,
  onSettings,
  onCommands,
  busy,
}: {
  copy: typeof en;
  locale: SetupLocale;
  onLocaleChange: (locale: SetupLocale) => void;
  onPrepare: () => void;
  onSettings: () => void;
  onCommands: () => void;
  busy: boolean;
}) {
  return (
    <>
      <Space size="middle">
        <span className="brand-mark">
          <Rocket />
        </span>
        <Typography.Text strong>{copy.brand}</Typography.Text>
        <Tag bordered={false} className="header-local">
          <Badge status="success" />
          {copy.local}
        </Tag>
      </Space>
    <Space>
      <Tooltip title={copy.openSettings}>
        <Button aria-label={copy.openSettings} icon={<Settings2 />} onClick={onSettings} disabled={busy} />
      </Tooltip>
      <Tooltip title={copy.openCommands}>
        <Button aria-label={copy.openCommands} icon={<TerminalSquare />} onClick={onCommands} />
      </Tooltip>
      <Tooltip title={copy.prepare}>
          <Button
            className="compact-preparation"
            icon={<BookOpen />}
            aria-label={copy.prepare}
            onClick={onPrepare}
          />
        </Tooltip>
        <label className="setup-visually-hidden" htmlFor="wizard-language">{copy.language}</label>
        <Select
          id="wizard-language"
          value={locale}
          onChange={onLocaleChange}
          options={[
            { value: "zh", label: "简体中文" },
            { value: "en", label: "English" },
            { value: "es", label: "Español" },
          ]}
          popupMatchSelectWidth={false}
        />
      </Space>
    </>
  );
}

/** @aiPurpose Present the current setup step and documentation navigation.
 * @aiUsage Pass the parent-derived step and breakpoint; guide links use the supplied callback.
 */
export function JourneyNavigation({
  copy,
  current,
  compact,
  onOpenGuide,
}: {
  copy: typeof en;
  current: number;
  compact: boolean;
  onOpenGuide: (path: string) => void;
}) {
  return (
    <nav aria-label={copy.journey}>
      <Typography.Text className="eyebrow">{copy.journey}</Typography.Text>
      <Steps
        current={current}
        direction={compact ? "horizontal" : "vertical"}
        responsive={false}
        size="small"
        items={["target", "check", "apply", "verify"].map((step, index) => {
          const Icon = STEP_ICONS[index];
          return {
            title: copy[`${step}Step` as MessageKey],
            description: copy[`${step}StepHint` as MessageKey],
            icon: <Icon />,
          };
        })}
      />
      <section className="sidebar-note">
        <Code2 />
        <Typography.Text strong>{copy.firstTime}</Typography.Text>
        <Typography.Paragraph type="secondary">
          {copy.firstTimeHint}
        </Typography.Paragraph>
        <Button
          type="link"
          onClick={() =>
            onOpenGuide("docs/getting-started/local-development.md")
          }
        >
          {copy.localGuide}
        </Button>
      </section>
      <Button
        type="text"
        icon={<BookOpen />}
        className="map-link"
        onClick={() => onOpenGuide("docs/README.md")}
      >
        {copy.documentMap}
      </Button>
    </nav>
  );
}

/** @aiPurpose Present the wizard heading and current step number.
 * @aiUsage Use the same copy and step as JourneyNavigation.
 */
export function PageHeading({ copy, current }: { copy: typeof en; current: number }) {
  return (
    <section className="page-heading">
      <Space>
        <Typography.Text className="eyebrow">{copy.eyebrow}</Typography.Text>
        <Tag bordered={false}>{String(current + 1).padStart(2, "0")} / 04</Tag>
      </Space>
      <Typography.Title level={1}>{copy.title}</Typography.Title>
      <Typography.Paragraph type="secondary">{copy.intro}</Typography.Paragraph>
    </section>
  );
}

/** @aiPurpose Present credential presence and service tutorial navigation.
 * @aiUsage Pass the safe context DTO; the parent owns guide disclosure and loading.
 */
export function PreparationContext({
  copy,
  context,
  onOpenGuide,
}: {
  copy: typeof en;
  context?: WizardContext;
  onOpenGuide: (path: string) => void;
}) {
  return (
    <section className="preparation-content">
      <Space className="context-title">
        <ShieldCheck />
        <Typography.Text strong>{copy.prepare}</Typography.Text>
      </Space>
      <Typography.Paragraph type="secondary">
        {copy.prepareHint}
      </Typography.Paragraph>
      {context ? (
        <List
          size="small"
          dataSource={context.inputs}
          renderItem={(input) => (
            <List.Item
              extra={
                <Tag
                  bordered={false}
                  color={input.present ? "success" : "default"}
                >
                  {input.present ? copy.present : copy.missing}
                </Tag>
              }
            >
              <Typography.Text className="credential-name">
                {input.name}
              </Typography.Text>
            </List.Item>
          )}
        />
      ) : (
        <Skeleton active paragraph={{ rows: 3 }} />
      )}
      <Typography.Paragraph className="private-note" type="secondary">
        {copy.credentialHint}
      </Typography.Paragraph>
      <Divider />
      <Typography.Title level={5}>{copy.tutorials}</Typography.Title>
      <List
        className="tutorial-links"
        dataSource={[...TUTORIALS]}
        renderItem={({ id, title, hint, Icon }) => (
          <List.Item>
            <Button
              type="text"
              block
              onClick={() =>
                onOpenGuide(`docs/getting-started/services/${id}.md`)
              }
            >
              <span className={`service-icon service-${id}`}>
                <Icon />
              </span>
              <span className="tutorial-label">
                <strong>
                  {title === "emailService" ? copy.emailService : title}
                </strong>
                <small>{copy[hint]}</small>
              </span>
              <ArrowUpRight />
            </Button>
          </List.Item>
        )}
      />
      <Space direction="vertical" className="compact-preparation">
        <Button
          type="link"
          onClick={() =>
            onOpenGuide("docs/getting-started/local-development.md")
          }
        >
          {copy.localGuide}
        </Button>
        <Button type="link" onClick={() => onOpenGuide("docs/README.md")}>
          {copy.documentMap}
        </Button>
      </Space>
    </section>
  );
}
