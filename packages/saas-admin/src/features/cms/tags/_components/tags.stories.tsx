/** @aiPurpose Cover tag editing, validation, failure retention and translation coverage using real components. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { CMS_CACHE_PURGE_OK } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { TagForm } from "./tag-form";
import { TagsTable } from "./tags-table";
import { TagLocaleSwitcher } from "./tag-locale-switcher";
import { CmsScenario, cmsScenarioMessages } from "../../_components/scenarios/cms-scenario.preview.tsx";
import { scenarioTag } from "../../_components/scenarios/cms.fixture.ts";
import { createCmsTagAction } from "../../_components/scenarios/cms-actions.mock.ts";

const meta = {
  title: "CMS/Tags", component: TagForm, subcomponents: { TagsTable, TagLocaleSwitcher },
  args: { mode: "create" },
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><div className="p-4"><Story /></div></CmsScenario>],
  parameters: { docs: { description: { component: "Actual tag form/table/translation blocks. Actions use typed local fixtures; App Router navigation uses Storybook's framework mock." } } },
} satisfies Meta<typeof TagForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CreateValidation: Story = {
  async play({ canvasElement, globals }) {
    const { cms } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: cms.createTag() }));
    await expect(await canvas.findByRole("textbox", { name: cms.nameRequiredLabel() })).toHaveAttribute("aria-invalid", "true");
    const validation = await getMessages({ locale: typeof globals.locale === "string" && isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientValidationMessages });
    const error = await canvas.findByText(validation.nameRequired());
    await waitFor(() => expect(error).toBeVisible());
    // ErrorList holder/item opacity and collapse motion affect the error text contrast.
    await waitFor(async () => {
      const help = Array.from(canvasElement.querySelectorAll(".ant-form-item-explain"));
      await expect(help.some((holder) => holder.contains(error))).toBe(true);
      await expect(canvasElement.querySelector(".ant-form-show-help-appear, .ant-form-show-help-enter, .ant-form-show-help-item-appear, .ant-form-show-help-item-enter")).toBeNull();
      await expect(help.some((holder) => holder.getAnimations({ subtree: true }).some((animation) => animation.playState === "running"))).toBe(false);
    });
  },
};
export const FailedCreateRetainsInput: Story = {
  beforeEach() { createCmsTagAction.mockResolvedValue({ serverError: { code: "SCENARIO_REFUSAL", message: "Scenario service unavailable" } }); },
  async play({ canvasElement, globals }) {
    const { cms } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    const name = canvas.getByRole("textbox", { name: cms.nameRequiredLabel() });
    await userEvent.type(name, scenarioTag.name);
    await expect(canvas.getByRole("textbox", { name: cms.slugRequiredLabel() })).toHaveValue(scenarioTag.slug);
    await userEvent.click(canvas.getByRole("button", { name: cms.createTag() }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Scenario service unavailable");
    await expect(name).toHaveValue(scenarioTag.name);
    await expect(createCmsTagAction).toHaveBeenCalled();
  },
};
export const EditWithTranslations: Story = {
  args: { mode: "edit", tag: scenarioTag },
  render: (args) => <div className="flex flex-col gap-4">
    <TagLocaleSwitcher slug={scenarioTag.slug} currentLocale={DEFAULT_LOCALE} siblings={[scenarioTag]} />
    <TagForm {...args} />
  </div>,
};
export const TagInventory: Story = {
  render: () => <TagsTable tags={[{ ...scenarioTag, entryCount: 2 }]} coverage={new Map([[scenarioTag.slug, new Set([DEFAULT_LOCALE])]])} showTranslations />,
};
export const EmptyInventory: Story = { render: () => <TagsTable tags={[]} coverage={new Map()} showTranslations /> };
export const DarkEdit: Story = { ...EditWithTranslations, globals: { theme: "dark" } };

export const CreateSuccess: Story = {
  beforeEach() { createCmsTagAction.mockResolvedValue({ data: { ...scenarioTag, cachePurge: CMS_CACHE_PURGE_OK } }); },
  async play({ canvasElement, globals }) {
    const { cms } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("textbox", { name: cms.nameRequiredLabel() }), scenarioTag.name);
    await userEvent.click(canvas.getByRole("button", { name: cms.createTag() }));
    const success = await within(canvasElement.ownerDocument.body).findByText(cms.tagCreated());
    await waitFor(() => expect(success).toBeVisible());
    await expect(createCmsTagAction).toHaveBeenCalledWith(expect.objectContaining({ name: scenarioTag.name, slug: scenarioTag.slug }));
  },
};
