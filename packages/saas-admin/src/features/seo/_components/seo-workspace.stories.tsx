/** @aiPurpose Exercise bounded SEO directory selection and explicit checks through controlled generated Actions. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { checkAdminSeoPagesAction } from "@xsaas/app/generated/browser/content.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminSeoChecksMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { adminSeoQuerySchema } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import { SeoDirectory } from "./seo-directory";
import { SeoPageDetail } from "./seo-page-detail";
import { SeoCheckPanel } from "./seo-check-panel";
import { withSeoConsole } from "./seo-console.preview.tsx";
import { seoFixtureBasis, seoFixtureInventory, seoFixtureReport, seoFixtureTree } from "./seo-workspace.fixture.ts";

const transportFailureMessage = "Scenario transport unavailable";

const meta = {
  title: "Admin/SEO/Directory workspace",
  component: SeoDirectory,
  subcomponents: { SeoPageDetail, SeoCheckPanel },
  decorators: [withSeoConsole],
  args: { query: adminSeoQuerySchema.parse({}), inventory: seoFixtureInventory, tree: null, sources: ["scenario-docs"], collections: ["guides"], unavailableFilter: false },
  parameters: { docs: { description: { component: "Authorized native directory projections with explicit caller-owned check results. Generated Actions are controlled Storybook substitutes; real HTTP, authorization and D1 behavior require integration tests." } } },
  beforeEach() {
    mocked(checkAdminSeoPagesAction).mockReset().mockResolvedValue({ data: seoFixtureReport });
  },
} satisfies Meta<typeof SeoDirectory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SelectPublishedPage: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminSeoChecksMessages });
    const canvas = within(canvasElement);
    const check = canvas.getByRole("button", { name: t.checkPages() });
    await expect(check).toBeDisabled();
    const selection = canvas.getByRole("checkbox", { name: seoFixtureInventory.rows[0].page.title });
    await userEvent.click(selection);
    await expect(selection).toBeChecked();
    await expect(canvas.getByRole("columnheader", { name: t.choosePages() })).toBeInTheDocument();
    await waitFor(() => expect(canvas.getByRole("button", { name: t.checkPages() })).toBeEnabled());
    await expect(checkAdminSeoPagesAction).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: t.checkPages() }));
    await expect(checkAdminSeoPagesAction).toHaveBeenCalledWith({ pages: [seoFixtureInventory.rows[0].seo.key] });
    await expect(await canvas.findByText(seoFixtureReport.reportId)).toBeVisible();
  },
};

export const PathGroups: Story = {
  args: { query: adminSeoQuerySchema.parse({ view: "tree" }), inventory: null, tree: seoFixtureTree },
};

export const MissingCandidate: Story = {
  render: () => <SeoPageDetail row={null} candidate={seoFixtureInventory.rows[0].page.candidate} source={seoFixtureBasis.sources[0]} readAt={seoFixtureBasis.collectedAt} publicHref={undefined} back={{ href: "/admin/seo/pages", lost: false }} />,
};

export const SourceFailed: Story = {
  globals: { theme: "dark" },
  render: () => <SeoPageDetail row={null} candidate={seoFixtureInventory.rows[0].page.candidate} source={{ sourceId: "scenario-docs", state: "failed", failureCode: "unavailable" }} readAt={seoFixtureBasis.collectedAt} publicHref={undefined} back={{ href: "/admin/seo/pages", lost: true }} />,
};

export const CheckRefused: Story = {
  beforeEach() {
    mocked(checkAdminSeoPagesAction).mockReset().mockRejectedValue(new Error(transportFailureMessage));
  },
  render: () => <SeoCheckPanel mode="pages" pages={[seoFixtureInventory.rows[0].seo.key!]} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminSeoChecksMessages });
    const canvas = within(canvasElement);
    const input = { pages: [seoFixtureInventory.rows[0].seo.key!] };
    const check = canvas.getByRole("button", { name: t.checkPages() });
    await userEvent.click(check);
    await expect(await canvas.findByText(transportFailureMessage)).toBeVisible();
    await expect(canvas.getByRole("alert")).toHaveTextContent(t.retryDescription());
    await waitFor(() => expect(check).toHaveAttribute("aria-busy", "false"));
    await waitFor(() => expect(check).toHaveAccessibleName(t.checkPages()));
    await expect(check).toBeEnabled();
    await expect(checkAdminSeoPagesAction).toHaveBeenCalledTimes(1);
    await expect(checkAdminSeoPagesAction).toHaveBeenNthCalledWith(1, input);

    mocked(checkAdminSeoPagesAction).mockResolvedValueOnce({});
    await userEvent.click(check);
    await expect(await canvas.findByText(t.resultMissing())).toBeVisible();
    await waitFor(() => expect(check).toHaveAttribute("aria-busy", "false"));
    await waitFor(() => expect(check).toHaveAccessibleName(t.checkPages()));
    await expect(check).toBeEnabled();
    await expect(checkAdminSeoPagesAction).toHaveBeenCalledTimes(2);
    await expect(checkAdminSeoPagesAction).toHaveBeenNthCalledWith(2, input);
    await expect(canvas.queryByText(seoFixtureReport.reportId)).not.toBeInTheDocument();
  },
};
