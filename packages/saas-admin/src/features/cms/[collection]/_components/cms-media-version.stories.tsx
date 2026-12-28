/** @aiPurpose Cover featured-image selection and version comparisons with real production controls. */
import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { FeaturedImageUpload } from "./featured-image-upload";
import { VersionHistory } from "./version-history";
import { CmsEditorLayout } from "./layouts/cms-editor-layout";
import { CmsVersionHistoryLayout } from "./layouts/cms-version-history-layout";
import { CmsScenario, cmsScenarioMessages } from "../../_components/scenarios/cms-scenario.preview.tsx";
import { scenarioCollection, scenarioEntry, scenarioVersion } from "../../_components/scenarios/cms.fixture.ts";
import { getCmsEntryVersionsAction, listCmsMediaForPickerAction } from "../../_components/scenarios/cms-actions.mock.ts";

const meta = {
  title: "CMS/Media and versions", component: FeaturedImageUpload, subcomponents: { VersionHistory, CmsEditorLayout, CmsVersionHistoryLayout },
  args: { collection: scenarioCollection, onChange: fn() },
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><div className="p-4"><Story /></div></CmsScenario>],
} satisfies Meta<typeof FeaturedImageUpload>;
export default meta;
type Story = StoryObj<typeof meta>;

export const EmptyFeaturedImage: Story = {};
export const EmptyMediaLibrary: Story = {
  beforeEach() { listCmsMediaForPickerAction.mockResolvedValue({ data: { media: [], page: 1, limit: 20 } }); },
  async play({ canvasElement, globals }) {
    const { cms, editor } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: cms.chooseMediaLibrary() }));
    const dialog = await body.findByRole("dialog");
    const empty = await within(dialog).findByText(editor.noMedia());
    await waitFor(() => expect(empty).toBeVisible());
  },
};
export const ComparedVersions: Story = {
  beforeEach() { getCmsEntryVersionsAction.mockResolvedValue({ data: [{ ...scenarioVersion, id: "latest-version", versionNumber: 2, title: scenarioEntry.title }, scenarioVersion] }); },
  render: () => <VersionScenario />,
  async play({ canvasElement, globals }) {
    const { cms } = await cmsScenarioMessages(globals.locale);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByRole("button", { name: new RegExp(cms.versionNumber({ number: scenarioVersion.versionNumber })) }));
    await expect(await body.findByRole("button", { name: cms.restoreVersion() })).toBeEnabled();
  },
};
export const FailedVersionRead: Story = { render: () => <VersionScenario /> };
export const AuthoringRegions: Story = {
  render: () => <CmsEditorLayout context={<p>Translation context</p>} publishing={<p>Publishing and metadata</p>}><p>Editorial document</p></CmsEditorLayout>,
};
export const VersionRegions: Story = {
  render: () => <CmsVersionHistoryLayout versions={<p>Saved snapshots</p>}><p>Content comparison</p></CmsVersionHistoryLayout>,
};
function VersionScenario() {
  const [open, setOpen] = useState(true);
  return <VersionHistory entryId={scenarioEntry.id} currentVersion={scenarioEntry} isOpen={open} onOpenChange={setOpen} />;
}
