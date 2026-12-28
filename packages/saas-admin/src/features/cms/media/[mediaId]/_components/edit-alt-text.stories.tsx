/** @aiPurpose Verify alt editing preserves failed input and clears successfully through the real action seam. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { CMS_CACHE_PURGE_OK } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import { EditAltText } from "./edit-alt-text";
import { CmsScenario, cmsScenarioMessages } from "../../../_components/scenarios/cms-scenario.preview.tsx";
import { scenarioMedia } from "../../../_components/scenarios/cms.fixture.ts";
import { updateCmsMediaAction } from "../../../_components/scenarios/cms-actions.mock.ts";

const meta = {
  title: "CMS/Media alt text", component: EditAltText,
  args: { mediaId: scenarioMedia.id, currentAlt: scenarioMedia.alt },
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><div className="p-4"><Story /></div></CmsScenario>],
} satisfies Meta<typeof EditAltText>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FailedSave: Story = {
  beforeEach() {
    updateCmsMediaAction.mockResolvedValue({ serverError: { code: "SCENARIO_REFUSAL", message: "Scenario service unavailable" } });
  },
  async play({ canvasElement, globals }) {
    const { media } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: media.edit() }));
    const alt = canvas.getByRole("textbox", { name: media.altText() });
    await userEvent.clear(alt);
    await userEvent.type(alt, "A revised accessible description");
    await userEvent.click(canvas.getByRole("button", { name: media.saveAltText() }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Scenario service unavailable");
    await expect(alt).toHaveValue("A revised accessible description");
  },
};
export const ClearAlt: Story = {
  beforeEach() {
    updateCmsMediaAction.mockResolvedValue({ data: { success: true, media: { ...scenarioMedia, alt: "" }, cachePurge: CMS_CACHE_PURGE_OK } });
  },
  async play({ canvasElement, globals }) {
    const { media } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: media.edit() }));
    await userEvent.clear(canvas.getByRole("textbox", { name: media.altText() }));
    await userEvent.click(canvas.getByRole("button", { name: media.saveAltText() }));
    await expect(await canvas.findByRole("button", { name: media.edit() })).toBeVisible();
    await expect(updateCmsMediaAction).toHaveBeenCalledWith({ mediaId: scenarioMedia.id, alt: "" });
  },
};
