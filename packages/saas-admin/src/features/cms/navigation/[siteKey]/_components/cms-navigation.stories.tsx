/** @aiPurpose Exercise selection, draft editing, navigation toolbar and error recovery with the real workbench. */
import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { cmsConfig } from "@xsaas/app/config/cms-collections.ts";
import { CmsNavigationManager } from "./cms-navigation-manager";
import { CmsNavigationManagerImpl } from "./cms-navigation-manager.impl.tsx";
import { CmsNavigationNodePanel } from "./cms-navigation-node-panel";
import { CmsNavigationTree } from "./cms-navigation-tree";
import { CmsNavigationEntryStatusBadge, CmsNavigationRow } from "./cms-navigation-row";
import { CmsNavigationToolbar, CmsNavigationFeedback, CmsNavigationAddPageDialog } from "./cms-navigation-editor-blocks";
import { buildEditableTree, flattenNavigationTree, type CmsNavigationEditorNode } from "./cms-navigation-tree-model";
import { CmsScenario, cmsScenarioMessages } from "../../../_components/scenarios/cms-scenario.preview.tsx";
import { scenarioEntry, scenarioNavigationKey, scenarioTree } from "../../../_components/scenarios/cms.fixture.ts";
import "../_layouts/cms-navigation-layout.scss";

import { saveCmsNavigationTreeAction } from "../../../_components/scenarios/cms-actions.mock.ts";

const meta = {
  title: "CMS/Navigation authoring", component: CmsNavigationManager,
  subcomponents: { CmsNavigationManagerImpl, CmsNavigationNodePanel, CmsNavigationTree, CmsNavigationEntryStatusBadge, CmsNavigationRow, CmsNavigationToolbar, CmsNavigationFeedback, CmsNavigationAddPageDialog },
  args: { entries: [scenarioEntry], initialTree: scenarioTree, entryLocalesByEntryId: {}, navigationKey: scenarioNavigationKey,
    navigationLabel: cmsConfig.navigations[scenarioNavigationKey].label, basePath: cmsConfig.navigations[scenarioNavigationKey].basePath, collectionLabelSingular: "Page" },
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><div className="p-4"><Story /></div></CmsScenario>],
  parameters: { docs: { description: { component: "Actual lazy workbench, selected node panel, tree and dialogs. URL state uses an in-memory nuqs adapter; safe-actions are finite typed fixtures and no live save or AI call is made." } } },
} satisfies Meta<typeof CmsNavigationManager>;
export default meta;
type Story = StoryObj<typeof meta>;

export const EditAndRetainFailedSave: Story = {
  beforeEach() {
    saveCmsNavigationTreeAction.mockResolvedValue({ serverError: { code: "SCENARIO_REFUSAL", message: "Scenario service unavailable" } });
  },
  async play({ canvasElement, globals }) {
    const { navigation, panel } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    const tree = await canvas.findByRole("tree");
    await userEvent.click(within(tree).getByText(scenarioTree.nodes[0].title));
    const title = await canvas.findByRole("textbox", { name: panel.title() });
    await userEvent.clear(title);
    await userEvent.type(title, "Revised editorial group");
    await userEvent.click(canvas.getByRole("button", { name: navigation.save() }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Scenario service unavailable");
    await expect(title).toHaveValue("Revised editorial group");
  },
};
export const DirectWorkbench: Story = { render: (args) => <CmsNavigationManagerImpl {...args} /> };
export const EmptyNavigation: Story = { args: { initialTree: { nodes: [], iconBodyByKey: {} }, entries: [] } };
export const DarkDraft: Story = { ...EditAndRetainFailedSave, globals: { theme: "dark" } };
export const TreeSelection: Story = {
  render: () => <TreeScenario />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const row = canvas.getByText(scenarioTree.nodes[0].title);
    await expect(row.closest('[role="treeitem"]')).toHaveAttribute("aria-selected", "false");
    await userEvent.click(row);
    await waitFor(() => expect(row.closest('[role="treeitem"]')).toHaveAttribute("aria-selected", "true"));
  },
};
export const NodePanel: Story = { render: () => <NodePanelScenario /> };
export const HiddenEntryStatus: Story = {
  render: () => <div className="flex flex-wrap gap-2"><CmsNavigationEntryStatusBadge status="draft" /><CmsNavigationEntryStatusBadge status="scheduled" /><CmsNavigationEntryStatusBadge status="published" /></div>,
};
export const EntryPicker: Story = {
  render: () => <CmsNavigationAddPageDialog open collectionLabelSingular="Page" navigationLabel="Editorial guides" entries={[scenarioEntry]} onCancel={fn()} onSelect={fn()} disabled={false} />,
};
export const Feedback: Story = {
  render: () => <CmsNavigationFeedback errorMessage="Scenario service unavailable" warningMessage="A saved draft remains pending publication." missingEntry={null} />,
};
export const ToolbarBusy: Story = {
  render: () => <CmsNavigationToolbar isDirty isSaving isTranslating={false} canAddNode unassignedEntryCount={1} nodeOptions={[]} selectedNodeId={null} onAddGroup={fn()} onAddPage={fn()} onSave={fn()} onSelect={fn()} />,
};

function TreeScenario() {
  const [selection, setSelection] = useState<string | null>(null);
  return <div className="cms-navigation-workbench"><CmsNavigationTree nodes={buildEditableTree(flattenNavigationTree(scenarioTree))}
    selectedNodeId={selection} revealVersion={0} resolvedPaths={new Map()} entryStatusById={new Map()} entryLocalesByEntryId={{}}
    translatableLocales={[...ENABLED_LOCALES]} navigationLabel="Editorial guides" isSaving={false} onSelect={setSelection} onMove={fn()} onCanMove={() => true} /></div>;
}
function NodePanelScenario() {
  const [selectedNode, setSelectedNode] = useState<CmsNavigationEditorNode>(flattenNavigationTree(scenarioTree)[0]);
  return <CmsNavigationNodePanel selectedNode={selectedNode} entries={[scenarioEntry]} availableEntries={[scenarioEntry]} collectionLabelSingular="Page"
    translatableLocales={[...ENABLED_LOCALES]} isTranslatingTitle={false} disabled={false} cancelLabel="Cancel" panelResolvedPath={null} panelResolvedAbsoluteUrl={null}
    selectedDescendantCount={0} usedIcons={[]} parentOptions={[]} canMoveUp={false} canMoveDown={false}
    onUpdateNode={({ updater }) => setSelectedNode(updater)} onTranslateTitle={fn()} onPickIcon={fn()} onRemoveSelectedNode={fn()} onMoveSibling={fn()} onMoveParent={fn()} onMoveToRoot={fn()} />;
}
