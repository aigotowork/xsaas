/** @aiPurpose Exercise media usage guards, failed deletion and pagination with native media components. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { MediaTable } from "./media-table";
import { MediaTableActions } from "./media-table-actions";
import { CmsScenario, cmsScenarioMessages } from "../../_components/scenarios/cms-scenario.preview.tsx";
import { scenarioMedia } from "../../_components/scenarios/cms.fixture.ts";
import { deleteCmsMediaAction } from "../../_components/scenarios/cms-actions.mock.ts";

const meta = {
  title: "CMS/Media inventory", component: MediaTable, subcomponents: { MediaTableActions },
  args: { media: [{ ...scenarioMedia, usageCount: 2 }], pagination: { page: 1, limit: 20, total: 1, pages: 1 } },
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><div className="p-4"><Story /></div></CmsScenario>],
  parameters: { docs: { description: { component: "Real media table and deletion modal. Non-image fixtures avoid external image requests. Server reads and real R2 purges are outside these browser scenarios." } } },
} satisfies Meta<typeof MediaTable>;
export default meta;
type Story = StoryObj<typeof meta>;

export const UsedMedia: Story = {
  async play({ canvasElement, globals }) {
    const { media } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: media.deleteTooltip() })).toBeDisabled();
    await expect(canvas.getByRole("link", { name: scenarioMedia.fileName })).toHaveAttribute("href", expect.stringContaining(scenarioMedia.id));
  },
};
export const EmptyMedia: Story = { args: { media: [], pagination: { page: 1, limit: 20, total: 0, pages: 0 } } };
export const FailedDelete: Story = {
  render: () => <MediaTableActions mediaId={scenarioMedia.id} usageCount={0} onDeleted={fn()} />,
  beforeEach() { deleteCmsMediaAction.mockResolvedValue({ serverError: { code: "SCENARIO_REFUSAL", message: "Scenario service unavailable" } }); },
  async play({ canvasElement, globals }) {
    const { media } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: media.deleteTooltip() });
    await userEvent.click(trigger);
    const dialog = await body.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: media.delete() }));
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent("Scenario service unavailable");
    await expect(deleteCmsMediaAction).toHaveBeenCalledWith({ mediaId: scenarioMedia.id });
    await waitFor(() => expect(within(dialog).getByRole("button", { name: media.cancel() })).toBeEnabled());
    const focused = canvasElement.ownerDocument.activeElement;
    if (!(focused instanceof HTMLElement)) {
      throw new Error("Expected a focused native dialog control before Escape");
    }
    await expect(dialog).toContainElement(focused);
    // rc-dialog reads legacy keyCode, which trusted browser keys supply.
    const keyboard = "__vitest_browser__" in globalThis
      ? (await import("vitest/browser")).userEvent
      : userEvent;
    await keyboard.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.click(trigger);
    const reopened = await body.findByRole("dialog");
    await waitFor(() => expect(reopened).toBeVisible());
  },
};
export const DarkUsedMedia: Story = { ...UsedMedia, globals: { theme: "dark" } };
