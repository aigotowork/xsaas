/** @aiPurpose Cover entry list loading, empty and recoverable failures with the real workspace table. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { CmsEntriesTable } from "./cms-entries-table";
import { CmsScenario, CmsWorkspaceScenario, cmsScenarioMessages } from "../../_components/scenarios/cms-scenario.preview.tsx";
import { scenarioCollection, scenarioEntry } from "../../_components/scenarios/cms.fixture.ts";
import { listCmsEntriesAction } from "../../_components/scenarios/cms-actions.mock.ts";

const meta = {
  title: "CMS/Entry inventory", component: CmsEntriesTable, args: { collection: scenarioCollection },
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><CmsWorkspaceScenario><div className="p-4"><Story /></div></CmsWorkspaceScenario></CmsScenario>],
} satisfies Meta<typeof CmsEntriesTable>;
export default meta;
type Story = StoryObj<typeof meta>;

export const DraftWithMissingTranslations: Story = {
  beforeEach() { listCmsEntriesAction.mockResolvedValue({ data: { entries: [{ ...scenarioEntry, missingLocales: ENABLED_LOCALES.filter((locale) => locale !== scenarioEntry.locale), translationGroupSize: 1 }], totalCount: 1 } }); },
  async play({ canvasElement }) {
    const link = await within(canvasElement).findByRole("link", { name: scenarioEntry.title });
    await expect(link).toHaveAttribute("href", expect.stringContaining("returnTo="));
  },
};
export const EmptyCollection: Story = { beforeEach() { listCmsEntriesAction.mockResolvedValue({ data: { entries: [], totalCount: 0 } }); } };
export const RecoverLoad: Story = {
  async play({ canvasElement, globals }) {
    const { cms } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    const retry = await canvas.findByRole("button", { name: cms.retry() });
    listCmsEntriesAction.mockResolvedValue({ data: { entries: [], totalCount: 0 } });
    await userEvent.click(retry);
    await waitFor(() => expect(canvas.queryByRole("alert")).not.toBeInTheDocument());
  },
};
