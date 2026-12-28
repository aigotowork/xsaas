/** @aiPurpose Cover real entry creation, dynamic fields, locale context and stale translation review. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FormProvider, useForm } from "react-hook-form";
import { Form } from "antd";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { CmsEntryFormInput } from "@xsaas/saas-server/modules/cms/schemas/entry.schema.ts";
import { CmsEntryForm } from "./cms-entry-form";
import { CmsEntryMetadata } from "./cms-entry-metadata";
import { CmsDynamicField } from "./cms-dynamic-field";
import { CmsEntryLocaleSwitcher } from "./cms-entry-locale-switcher";
import { CmsTranslationStaleBanner } from "./cms-translation-stale-banner";
import { CmsScenario, CmsWorkspaceScenario, cmsScenarioMessages } from "../../_components/scenarios/cms-scenario.preview.tsx";
import { scenarioCollection, scenarioEntry } from "../../_components/scenarios/cms.fixture.ts";
import { listCmsTagsAction, getCmsEntryVersionCountAction, createCmsEntryAction } from "../../_components/scenarios/cms-actions.mock.ts";

const meta = {
  title: "CMS/Entry authoring", component: CmsEntryForm,
  subcomponents: { CmsEntryMetadata, CmsDynamicField, CmsEntryLocaleSwitcher, CmsTranslationStaleBanner },
  args: { collection: scenarioCollection, mode: "create", pageTitle: "Editorial workflow", pageSubtitle: "", returnTo: `/admin/cms/${scenarioCollection}` },
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><CmsWorkspaceScenario><Story /></CmsWorkspaceScenario></CmsScenario>],
  beforeEach() {
    listCmsTagsAction.mockResolvedValue({ data: [] });
    getCmsEntryVersionCountAction.mockResolvedValue({ data: 0 });
  },
  parameters: { docs: { description: { component: "Production entry form, native RHF validation and actual TipTap editor within an isolated Data Router. CMS Actions are typed Storybook fixtures; no D1, translation provider or upload service is contacted." } } },
} satisfies Meta<typeof CmsEntryForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CreateValidation: Story = {
  async play({ canvasElement, globals }) {
    const { cms, editor } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    if ("__vitest_browser__" in globalThis) {
      const [{ page }, { expect: browserExpect }] = await Promise.all([import("vitest/browser"), import("vitest")]);
      const contentArea = page.getByRole("textbox", { name: editor.contentArea() });
      await browserExpect.element(contentArea).toBeVisible();
      await expect(canvasElement).toContainElement(contentArea.element());
    } else {
      await expect(await canvas.findByRole("textbox", { name: editor.contentArea() })).toBeVisible();
    }
    await userEvent.click(canvas.getByRole("button", { name: cms.saveDraft() }));
    await expect(canvas.getByRole("textbox", { name: cms.titleRequiredLabel() })).toHaveFocus();
    await expect(createCmsEntryAction).not.toHaveBeenCalled();
    // Native form-help opacity must settle before portable stories pause it for axe.
    const titleHelp = canvasElement.querySelector(".cms-entry-form-title .ant-form-item-explain");
    await expect(titleHelp).not.toBeNull();
    await waitFor(async () => {
      await expect(canvasElement.querySelector(".ant-form-show-help-appear, .ant-form-show-help-enter, .ant-form-show-help-item-appear, .ant-form-show-help-item-enter")).toBeNull();
      await expect(titleHelp?.getAnimations({ subtree: true }).some((animation) => animation.playState === "running")).toBe(false);
    });
  },
};
export const EditDraft: Story = { args: { mode: "edit", entry: scenarioEntry } };
export const DarkDraft: Story = { ...EditDraft, globals: { theme: "dark" } };
export const DynamicFields: Story = { render: () => <DynamicFieldsScenario /> };
export const TranslationContext: Story = { render: () => <TranslationContextScenario /> };
export const StaleTranslation: Story = {
  render: () => <CmsTranslationStaleBanner entryId={scenarioEntry.id} staleFields={["title", "content"]} onContentReplaced={fn()} />,
  async play({ canvasElement, globals }) {
    const { cms } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: cms.markCurrent() }));
    await expect(await canvas.findByText(cms.updateError())).toBeVisible();
    await expect(canvas.getByRole("button", { name: cms.retranslate() })).toBeEnabled();
  },
};

function DynamicFieldsScenario() {
  const form = useForm<CmsEntryFormInput>({ defaultValues: { fields: { summary: "", featured: false, order: 1 } } });
  return <FormProvider {...form}><Form layout="vertical" className="p-4">
    <CmsDynamicField field={{ name: "summary", label: "Summary", type: "textarea", required: false, validation: { maxLength: 200 } }} />
    <CmsDynamicField field={{ name: "featured", label: "Featured", type: "boolean", required: false }} />
    <CmsDynamicField field={{ name: "order", label: "Reading order", type: "number", required: false, validation: { min: 1, max: 20 } }} />
  </Form></FormProvider>;
}
function TranslationContextScenario() {
  const form = useForm<CmsEntryFormInput>();
  return <FormProvider {...form}><CmsEntryLocaleSwitcher collection={scenarioCollection} slug={scenarioEntry.slug} currentLocale={DEFAULT_LOCALE}
    siblings={[]} returnTo={`/admin/cms/${scenarioCollection}?status=draft&page=2`} onBeforeNavigate={fn()} /></FormProvider>;
}
