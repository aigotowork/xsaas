/** @aiPurpose Verify landing content, environment variants and bounded layout accessibility. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { GITHUB_REPO_URL } from "@xsaas/app/config/constants.ts";
import { LandingPreview, LandingStateGallery } from "./landing.preview.tsx";
import { Hero } from "../hero";
import { Stack } from "../stack";
import { Features } from "../features";
import { landingEnvironments } from "./landing.fixture.ts";

const meta = {
  title: "Marketing/Landing/Page",
  component: LandingPreview,
  subcomponents: { Hero, Stack, Features },
  args: { locale: DEFAULT_LOCALE },
  argTypes: { locale: { control: false, description: "Uses the locale toolbar so server and client content share one language." } },
  parameters: {
    docs: { description: { component: "Public landing content: introduction, stack, capabilities, clone action and FAQ. Uses actual production sections. GitHub stars are fixed at the preview boundary; routing, metadata and Worker behavior remain application E2E obligations. See landing.feature.mdx for the scenario contract." } },
  },
  render: (args, context) => <LandingPreview {...args} locale={context.globals.locale} />,
} satisfies Meta<typeof LandingPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Overview: Story = {
  parameters: { docs: { description: { story: "LAND-01. A visitor reads the public landing sections and can find repository and demo entry points. At each test viewport the document, headings and action controls must fit their containing layout." } } },
  async play({ canvasElement, step }) {
    const canvas = within(canvasElement);
    await step("Read the introduction and discover entry points", async () => {
      await expect(await canvas.findByRole("heading", { level: 1 })).toBeVisible();
      await expect(canvas.getAllByRole("link").filter((link) => link.getAttribute("href") === GITHUB_REPO_URL).length).toBeGreaterThan(0);
    });
    await step("Check document and meaningful content geometry", async () => {
      const document = canvasElement.ownerDocument;
      await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth + 1);
      for (const element of canvasElement.querySelectorAll<HTMLElement>("h1, h2, h3, button, a")) {
        const box = element.getBoundingClientRect();
        if (box.width === 0 || box.height === 0) {
          continue;
        }
        await expect(box.left).toBeGreaterThanOrEqual(-1);
        await expect(box.right).toBeLessThanOrEqual(document.documentElement.clientWidth + 1);
      }
    });
  },
};

export const Dark: Story = {
  ...Overview,
  globals: { theme: "dark" },
  parameters: { docs: { description: { story: "LAND-02. The same production sections in the dark theme; repeat the entry-point and layout checks using dark semantic tokens." } } },
};

export const Chinese: Story = {
  ...Overview,
  globals: { locale: "zh" },
  parameters: { docs: { description: { story: "LAND-03. Chinese server and client catalogues must render together without introducing horizontal overflow." } } },
};

export const Spanish: Story = {
  ...Overview,
  globals: { locale: "es" },
  parameters: { docs: { description: { story: "LAND-04. Longer Spanish headings and actions must remain reachable at desktop and narrow widths." } } },
};

export const StateGallery: Story = {
  globals: { theme: "light" },
  render: (_args, context) => <LandingStateGallery theme={context.globals.theme === "dark" ? "dark" : "light"} />,
  parameters: {
    docs: { description: { story: "Compare fixture-backed languages side by side using the FAQ and clone action. Each document uses one theme and one FAQ per language, keeping landmark names distinct. This is a comparison entry, not a user-journey execution." } },
  },
  async play({ canvasElement }) {
    for (const environment of landingEnvironments) {
      const region = within(canvasElement).getByRole("region", { name: environment.id });
      await expect(await within(region).findAllByRole("button")).not.toHaveLength(0);
    }
  },
};

/**
 * @aiPurpose Check the language comparison gallery in a coherent dark document.
 * @aiUsage Keeps dark tokens consistent for all descendants and retains every accessibility rule.
 */
export const DarkStateGallery: Story = { ...StateGallery, globals: { theme: "dark" } };
