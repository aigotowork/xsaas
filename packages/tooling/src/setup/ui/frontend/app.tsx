/** @aiPurpose A staged, component-based operator workspace for template initialization. */
import { useEffect, useRef, useState } from "react";
import { Alert, Drawer, Grid, Skeleton, Space } from "antd";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, TerminalSquare } from "lucide-react";
import type { Root } from "mdast";

import type { WizardJob, WizardTarget } from "../contracts.ts";
import { GuideDocument } from "./guide.tsx";
import { WizardLayout } from "./layouts/wizard-layout.tsx";
import { EnvironmentSettings } from "./components/environment-settings.tsx";
import { PreparationActions } from "./components/preparation-actions.tsx";
import { WorkspaceHeader, JourneyNavigation, PageHeading, PreparationContext } from "./components/wizard-navigation.tsx";
import { ProjectTargetForm } from "./components/project-target-form.tsx";
import { OperationReport } from "./components/setup-results.tsx";
import type { PreparationActionId } from "../preparation-contracts.ts";
import { useSetupWizard, wizardRequest } from "./state.ts";
import en from "./messages/en.json";
import es from "./messages/es.json";
import zh from "./messages/zh.json";

const COPIES = { en, es, zh };

/** @aiPurpose Compose the operator journey, contextual help and recoverable setup reports.
 * @aiUsage Mount inside the tool's Ant Design and Motion providers; no application session is needed.
 */
export function WizardApp({
  locale,
  onLocaleChange,
}: {
  locale: keyof typeof COPIES;
  onLocaleChange: (locale: keyof typeof COPIES) => void;
}) {
  const copy = COPIES[locale];
  const wizard = useSetupWizard();
  const [screen, setScreen] = useState<"target" | "report">("target");
  const [preparationOpen, setPreparationOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsTrigger = useRef<HTMLElement | null>(null);
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [preparationBusy, setPreparationBusy] = useState(false);
  const [selectedAction, setSelectedAction] = useState<PreparationActionId>();
  const [guide, setGuide] = useState<{
    path: string;
    anchor?: string;
    tree?: Root;
    failed?: boolean;
  }>();
  const screens = Grid.useBreakpoint();
  const job = wizard.job;
  const setupBusy = wizard.requesting || job?.state === "running";
  const busy = setupBusy || preparationBusy;
  const current = journeyStep({ screen, job });

  useEffect(() => {
    if (wizard.context?.job) {
      setScreen("report");
    }
  }, [wizard.context?.job?.id]);

  async function openGuide(path: string) {
    const [documentPath, anchor] = path.split("#", 2);
    setGuide({ path: documentPath, anchor });
    try {
      const document = await wizardRequest<{ path: string; tree: Root }>({
        path: `/guide?path=${encodeURIComponent(documentPath)}`,
      });
      setGuide((current) => (current?.path === documentPath ? { ...document, anchor } : current));
    } catch {
      setGuide((current) =>
        current?.path === documentPath ? { path: documentPath, anchor, failed: true } : current,
      );
    }
  }

  async function inspect(target: WizardTarget) {
    if (await wizard.start({ action: "check", target })) {
      setScreen("report");
    }
  }

  function openPreparationAction(action: PreparationActionId) {
    setSelectedAction(action);
    setGuide(undefined);
    setCommandsOpen(true);
  }

  function refreshContext() {
    void wizard.refresh().catch(() => {
      // The request hook retains the visible operation; the next inspection reconnects.
    });
  }

  function openSettings() {
    settingsTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSettingsOpen(true);
  }

  const header = (
    <WorkspaceHeader
      copy={copy}
      locale={locale}
      onLocaleChange={onLocaleChange}
      onPrepare={() => setPreparationOpen(true)}
      onSettings={openSettings}
      onCommands={() => setCommandsOpen(true)}
      busy={busy}
    />
  );
  const navigation = (
    <JourneyNavigation
      copy={copy}
      current={current}
      compact={!screens.lg}
      onOpenGuide={(path) => {
        void openGuide(path);
      }}
    />
  );
  const context = (
    <PreparationContext
      copy={copy}
      context={wizard.context}
      onOpenGuide={(path) => {
        setPreparationOpen(false);
        void openGuide(path);
      }}
    />
  );
  return (
    <WizardLayout header={header} navigation={navigation} context={context}>
      <PageHeading copy={copy} current={current} />
      {wizard.error && (
        <Alert type="error" showIcon message={copy[wizard.error]} closable />
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.section
          key={screen}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="stage-content"
        >
          <WizardContent
            wizard={wizard} screen={screen} busy={busy} copy={copy} locale={locale}
            onInspect={inspect} onOpenGuide={openGuide} onOpenSettings={openSettings}
            onOpenCommands={(action) => {
              setSelectedAction(action);
              setCommandsOpen(true);
            }}
            onEdit={() => setScreen("target")}
          />
        </motion.section>
      </AnimatePresence>
      <Drawer
        title={copy.prepare}
        open={preparationOpen}
        onClose={() => setPreparationOpen(false)}
        width="min(var(--setup-preparation-width), 100vw)"
        destroyOnHidden
      >
        {context}
      </Drawer>
      <Drawer
        title={
          <Space>
            <BookOpen />
            {copy.guide}
          </Space>
        }
        open={Boolean(guide)}
        onClose={() => setGuide(undefined)}
        width="min(var(--setup-guide-width), 100vw)"
        className="tutorial-drawer"
        destroyOnHidden
      >
        <GuideContent guide={guide} locale={locale} onPreparationAction={openPreparationAction} onOpenGuide={openGuide} />
      </Drawer>
      <EnvironmentSettings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onClosed={() => settingsTrigger.current?.focus({ preventScroll: true })}
        locale={locale}
        busy={busy}
        onSaved={refreshContext}
      />
      <Drawer
        title={<Space><TerminalSquare />{copy.openCommands}</Space>}
        open={commandsOpen}
        onClose={() => setCommandsOpen(false)}
        width="min(var(--setup-guide-width), 100vw)"
      >
        <PreparationActions
          locale={locale}
          disabled={setupBusy}
          initialAction={selectedAction}
          onBusyChange={setPreparationBusy}
          onComplete={refreshContext}
          onRecheck={() => {
            setCommandsOpen(false);
            if (job) {
              void inspect(job.target);
            }
          }}
        />
      </Drawer>
    </WizardLayout>
  );
}

function WizardContent({ wizard, screen, busy, copy, locale, onInspect, onOpenGuide, onOpenSettings, onOpenCommands, onEdit }: {
  wizard: ReturnType<typeof useSetupWizard>;
  screen: "target" | "report";
  busy: boolean;
  copy: typeof en;
  locale: keyof typeof COPIES;
  onInspect: (target: WizardTarget) => Promise<void>;
  onOpenGuide: (path: string) => Promise<void>;
  onOpenSettings: () => void;
  onOpenCommands: (action?: PreparationActionId) => void;
  onEdit: () => void;
}) {
  const job = wizard.job;
  return (
    !wizard.context ? (
      <Skeleton active paragraph={{ rows: 8 }} />
    ) : screen === "target" || !job ? (
      <ProjectTargetForm
        copy={copy}
        setupCommand={wizard.context.setupCommand}
        target={job?.target ?? wizard.context.target}
        busy={busy}
        onInspect={(target) => {
          void onInspect(target);
        }}
        onOpenGuide={(path) => {
          void onOpenGuide(path);
        }}
      />
    ) : (
      <OperationReport
        key={job.id}
        copy={copy}
        setupCommand={wizard.context.setupCommand}
        locale={locale}
        job={job}
        siteUrl={wizard.context?.siteUrl}
        hasAdminPassword={wizard.context?.inputs.some((input) => input.name === "SETUP_ADMIN_PASSWORD" && input.present) ?? false}
        busy={busy}
        canApply={wizard.context?.planId === job.id}
        onOpenSettings={onOpenSettings}
        onOpenCommands={onOpenCommands}
        onEdit={onEdit}
        onApply={(adminPassword) => {
          void wizard.start({
            action: "apply",
            target: job.target,
            adminPassword,
          });
        }}
        onRecheck={() => {
          void wizard.start({ action: "check", target: job.target });
        }}
        onOpenGuide={(path) => {
          void onOpenGuide(path);
        }}
      />
    )
  );
}

function GuideContent({ guide, locale, onPreparationAction, onOpenGuide }: {
  guide?: { path: string; anchor?: string; tree?: Root; failed?: boolean };
  locale: keyof typeof COPIES;
  onPreparationAction: (action: PreparationActionId) => void;
  onOpenGuide: (path: string) => Promise<void>;
}) {
  const copy = COPIES[locale];
  return (
    guide?.failed ? (
      <Alert type="error" message={copy["guide-not-found"]} />
    ) : guide?.tree ? (
      <GuideDocument
        locale={locale}
        tree={guide.tree}
        path={guide.path}
        anchor={guide.anchor}
        onPreparationAction={onPreparationAction}
        onNavigate={(path) => {
          void onOpenGuide(path);
        }}
      />
    ) : (
      <Skeleton active paragraph={{ rows: 10 }} />
    )
  );
}

function journeyStep({ screen, job }: { screen: "target" | "report"; job?: WizardJob }): number {
  if (screen === "target") {
    return 0;
  }
  if (job?.action === "check") {
    return ["ready", "incomplete"].includes(job.state) ? 2 : 1;
  }
  return job?.state === "ready" ? 3 : 2;
}
