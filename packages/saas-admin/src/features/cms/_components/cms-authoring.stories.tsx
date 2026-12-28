/** @aiPurpose Exercise publication labels, translation controls and retained post-write feedback. */
import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "antd";
import { expect, fn, userEvent, within } from "storybook/test";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { CMS_CACHE_PURGE_OK } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import { CmsEntryStatusBadge } from "./cms-entry-status-badge";
import { LocaleCoverageBadges } from "./locale-coverage-badges";
import { CmsTranslationSwitcher } from "./cms-translation-switcher";
import { CmsWriteFeedback, useWarnAfterCmsWrite } from "./zone-purge-warning";
import { CmsScenario, cmsScenarioMessages } from "./scenarios/cms-scenario.preview.tsx";

const meta = {
  title: "CMS/Authoring context", component: CmsTranslationSwitcher,
  subcomponents: { CmsEntryStatusBadge, LocaleCoverageBadges, CmsWriteFeedback },
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><Story /></CmsScenario>],
  args: { currentLocale: DEFAULT_LOCALE, siblings: [], hrefForSibling: () => "/admin/cms", onCreate: fn(), isExecuting: false, aiEnabled: true, onAiEnabledChange: fn() },
  parameters: { docs: { description: { component: "Production translation controls and write feedback. Creation callbacks are spies; post-commit feedback uses the real context and selector. No CMS write is performed." } } },
} satisfies Meta<typeof CmsTranslationSwitcher>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TranslationPreference: Story = {
  render: (args) => <TranslationPreferenceScenario {...args} />,
  async play({ canvasElement, globals, args }) {
    if (ENABLED_LOCALES.length <= 1) {
      return;
    }
    const { cms } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    const checkbox = canvas.getByRole("checkbox", { name: cms.autoTranslate() });
    await expect(checkbox).toBeChecked();
    await userEvent.click(checkbox);
    await expect(checkbox).not.toBeChecked();
    await expect(args.onAiEnabledChange).toHaveBeenCalledWith(false);
    const target = ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE);
    if (target) {
      await userEvent.click(canvas.getAllByRole("button")[0]);
      await expect(args.onCreate).toHaveBeenCalledWith(target);
    }
  },
};

export const BusyTranslations: Story = { args: { isExecuting: true } };
export const PublicationAndCoverage: Story = {
  render: () => <div className="flex flex-col gap-4 p-4">
    <div className="flex flex-wrap gap-2">{["draft", "published", "scheduled", "archived"].map((status) => <CmsEntryStatusBadge key={status} status={status} />)}</div>
    <LocaleCoverageBadges currentLocale={DEFAULT_LOCALE} translatedLocales={new Set([DEFAULT_LOCALE])} />
  </div>,
};
export const CommittedWriteWarning: Story = {
  render: () => <WriteFeedbackScenario />,
  async play({ canvasElement, globals }) {
    const { cms } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Save with delayed effects" }));
    await expect(await canvas.findByText(cms.postCommitFailedTitle())).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Save with completed effects" }));
    await expect(canvas.queryByText(cms.postCommitFailedTitle())).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Save with delayed effects" }));
    await expect(await canvas.findByText(cms.postCommitFailedTitle())).toBeVisible();
  },
};
export const DarkCommittedWriteWarning: Story = { ...CommittedWriteWarning, globals: { theme: "dark" } };

function TranslationPreferenceScenario(args: ComponentProps<typeof CmsTranslationSwitcher>) {
  const [aiEnabled, setAiEnabled] = useState(args.aiEnabled);
  return <CmsTranslationSwitcher {...args} aiEnabled={aiEnabled} onAiEnabledChange={(enabled) => { setAiEnabled(enabled); args.onAiEnabledChange(enabled); }} />;
}
function WriteFeedbackScenario() {
  const warn = useWarnAfterCmsWrite();
  return <div className="flex flex-wrap gap-2 p-4">
    <Button onClick={() => warn({ postCommitFailed: true })}>Save with delayed effects</Button>
    <Button onClick={() => warn({ cachePurge: CMS_CACHE_PURGE_OK })}>Save with completed effects</Button>
  </div>;
}
