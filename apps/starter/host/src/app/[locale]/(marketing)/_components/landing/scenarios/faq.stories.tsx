/** @aiPurpose Exercise FAQ disclosure states, keyboard focus and native accessibility checks. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Suspense } from "react";
import { expect, userEvent, within } from "storybook/test";
import { FAQ } from "../faq";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { FAQ_ENTRIES, FAQ_QUESTION_KEY } from "@xsaas/app/config/constants/public-site/faq.ts";
import { landingCatalogs } from "./landing.fixture.ts";

const meta = {
  title: "Marketing/Landing/FAQ",
  component: FAQ,
  args: { locale: DEFAULT_LOCALE },
  argTypes: { locale: { control: false, description: "Uses the locale toolbar so server and client content share one language." } },
  parameters: { docs: { description: { component: "Visitor questions and rich answers. The single accordion starts closed, permits one open question and can collapse again. Answers remain in the DOM for find-in-page and Markdown extraction; DOM presence alone does not mean an answer is expanded." } } },
  render: (args, context) => <Suspense><FAQ {...args} locale={context.globals.locale} /></Suspense>,
} satisfies Meta<typeof FAQ>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {
  parameters: { docs: { description: { story: "LAND-FAQ-01. A new visitor encounters all questions closed; answers remain searchable in the DOM." } } },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await canvas.findAllByRole("button");
    for (const trigger of canvas.getAllByRole("button")) {
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
    }
  },
};

/**
 * @aiPurpose Keep a keyboard-expanded answer mounted for the native accessibility gate.
 * @aiUsage Run with the shared locale toolbar and desktop/mobile browser instances.
 */
export const KeyboardExpanded: Story = {
  tags: ["interaction"],
  parameters: { docs: { description: { story: "LAND-FAQ-03. Enter expands the first question, Tab reaches its answer link and Shift+Tab restores the trigger. Leave the answer open for the native accessibility scan." } } },
  async play({ canvasElement, globals, step }) {
    const canvas = within(canvasElement);
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const questions = landingCatalogs[locale].Landing.Faq;
    const first = await canvas.findByRole("button", { name: questions[FAQ_ENTRIES[0].key][FAQ_QUESTION_KEY] });
    const firstQuestion = questions[FAQ_ENTRIES[0].key][FAQ_QUESTION_KEY];
    await step("Expand the first question using the keyboard", async () => {
      first.focus();
      await userEvent.keyboard("{Enter}");
      await expect(first).toHaveFocus();
      await expect(first).toHaveAttribute("aria-expanded", "true");
      const panel = canvas.getByRole("region", { name: firstQuestion });
      await expect(panel).toBeVisible();
      await expect(panel).toHaveAttribute("id", first.getAttribute("aria-controls"));
    });
    await step("Reach the expanded answer link and return to its question", async () => {
      const panel = canvas.getByRole("region", { name: firstQuestion });
      await userEvent.tab();
      await expect(within(panel).getByRole("link")).toHaveFocus();
      await userEvent.tab({ shift: true });
      await expect(first).toHaveFocus();
    });
  },
};

export const ReadAndSwitch: Story = {
  tags: ["interaction"],
  parameters: { docs: { description: { story: "LAND-FAQ-02. With all questions closed, a visitor opens a question by keyboard, switches to another by pointer and collapses it. Expanded state and focus must reflect the action." } } },
  async play({ canvasElement, globals, step }) {
    const canvas = within(canvasElement);
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const questions = landingCatalogs[locale].Landing.Faq;
    const first = await canvas.findByRole("button", { name: questions[FAQ_ENTRIES[0].key][FAQ_QUESTION_KEY] });
    const second = canvas.getByRole("button", { name: questions[FAQ_ENTRIES[1].key][FAQ_QUESTION_KEY] });
    await step("Open the first question with the keyboard", async () => {
      first.focus();
      await userEvent.keyboard("{Enter}");
      await expect(first).toHaveFocus();
      await expect(first).toHaveAttribute("aria-expanded", "true");
    });
    await step("Switch to a different question", async () => {
      await userEvent.click(second);
      await expect(first).toHaveAttribute("aria-expanded", "false");
      await expect(second).toHaveAttribute("aria-expanded", "true");
      const panel = canvasElement.ownerDocument.getElementById(second.getAttribute("aria-controls") ?? "");
      await expect(panel).toBeVisible();
    });
    await step("Collapse the active question", async () => {
      await userEvent.keyboard(" ");
      await expect(second).toHaveAttribute("aria-expanded", "false");
    });
  },
};
