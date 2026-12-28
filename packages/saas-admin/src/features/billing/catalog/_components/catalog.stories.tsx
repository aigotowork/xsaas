/** @aiPurpose Inspect immutable catalog rules, relationship navigation, current binding readiness and recoverable draft validation. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { adminScene } from "../../../_components/scenarios/admin-scene.preview.tsx";
import { CatalogDetail } from "./catalog-detail";
import { CatalogCollection } from "./catalog-collection";
import { CatalogBindings } from "./catalog-bindings";
import { CatalogReadiness } from "./catalog-readiness";
import { CatalogRelations } from "./catalog-relations";
import { CatalogRules } from "./catalog-rules";
import { CatalogEditor } from "./catalog-editor";
import { catalog, product, packageDefinition, paidPackage, meter, wallet, binding } from "../../_components/scenarios/billing.fixture.ts";
import { exportBillingDraftAction } from "../../_components/scenarios/admin-billing.actions.preview.ts";
import type { CatalogDetailView, CatalogCollectionView } from "@xsaas/saas-server/modules/administration/billing/console/catalog-contracts.ts";
import { catalogConsoleQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/catalog-console.schema.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

const entry = { collection: "products", id: product.id, revision: product.revision, name: product.name, definition: product, content: null, saleIds: [catalog.sales[0].id] } as const;
const detail: CatalogDetailView = { entry: { ...entry, saleIds: [...entry.saleIds] }, readiness: { status: "unbound", code: "binding_missing" }, dependencies: [{ from: entry, to: { collection: "packages", ...paidPackage }, kind: "contains" }], dependents: [], revisions: [{ ...entry, saleIds: [...entry.saleIds] }], related: [{ collection: "packages", ...paidPackage, definition: paidPackage, content: null, saleIds: [] }, { collection: "wallets", ...wallet, definition: wallet, content: null, saleIds: [] }] };
const collection: CatalogCollectionView = { query: catalogConsoleQuerySchema.parse({ collection: "products" }), entries: [detail.entry], total: 1, readiness: [{ ...product, readiness: detail.readiness! }] };
const meta = {
  title: "Admin/Billing/Immutable catalog",
  component: CatalogDetail,
  subcomponents: { CatalogCollection, CatalogBindings, CatalogReadiness, CatalogRelations, CatalogRules, CatalogEditor },
  args: { detail, returnTo: "/admin/billing/catalog/products", locale: DEFAULT_LOCALE },
  decorators: [adminScene],
  parameters: { docs: { description: { component: "Published versions and configured test bindings are synthetic native contracts. Readiness is configuration evidence, not a Stripe verification or payment. Draft validation uses a controlled Action; no download or deployment runs automatically." } } },
} satisfies Meta<typeof CatalogDetail>;
export default meta;
type Story = StoryObj<typeof meta>;

export const UnboundProductAndFixedPackage: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingCatalogConsoleMessages });
    await expect(await canvas.findByText(t.binding_missing())).toBeVisible();
    const links = canvas.getAllByRole("link", { name: new RegExp(paidPackage.id) });
    await expect(links[0]).toHaveAttribute("href", expect.stringContaining(`/packages/${paidPackage.id}/${paidPackage.revision}`));
    const raw = canvas.getByRole("button", { name: (name) => name.endsWith(t.rawJson()) });
    raw.focus();
    await userEvent.keyboard("{Enter}");
    await expect(raw).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(canvas.getByText(/"amountMinor": 2500/)).toBeVisible());
    // Portable stories pause animations before axe; inspect the fully opened disclosure.
    const panel = canvas.getByText(/"amountMinor": 2500/).closest(".ant-collapse-content");
    await expect(panel).not.toBeNull();
    await waitFor(async () => {
      await expect(panel).not.toHaveClass("ant-motion-collapse");
      await expect(panel?.getAnimations({ subtree: true }).some((animation) => animation.playState === "running")).toBe(false);
    });
  },
};
export const FullCatalogSearch: Story = { render: () => <CatalogCollection view={collection} /> };
export const NoCatalogMatches: Story = { render: () => <CatalogCollection view={{ ...collection, entries: [], total: 0 }} /> };
export const RetainedBindingDoesNotImplyCurrentReadiness: Story = {
  render: () => <CatalogBindings view={{ products: collection, environment: { accountId: "acct_current_preview", mode: "test" }, bindings: [{ binding, readiness: { status: "blocked", code: "binding_conflict" } }] }} returnTo="/admin/billing/catalog/products" />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("acct_current_preview")).toBeVisible();
    await expect(canvas.getByText(binding.accountId)).toBeVisible();
    await expect(canvas.getByText(binding.priceId)).toBeVisible();
  },
};
export const PackageExpiryAndMeterPricing: Story = {
  render: () => <><CatalogRules definition={packageDefinition} related={detail.related} returnTo="/admin/billing/catalog/packages" locale={DEFAULT_LOCALE} /><CatalogRules definition={meter} related={detail.related} returnTo="/admin/billing/catalog/meters" locale={DEFAULT_LOCALE} /></>,
};
export const DraftRejectedAndCorrected: Story = {
  beforeEach() {
    const previous = sessionStorage.getItem("billing-admin-catalog-draft");
    sessionStorage.setItem("billing-admin-catalog-draft", "{}");
    exportBillingDraftAction.mockReset().mockResolvedValueOnce({ data: { success: false, issues: ["products: missing fixed package reference"] } })
      .mockResolvedValue({ data: { success: true, content: JSON.stringify(catalog), filename: "preview-catalog.json", files: [] } });
    return () => {
      if (previous === null) {
        sessionStorage.removeItem("billing-admin-catalog-draft");
      } else {
        sessionStorage.setItem("billing-admin-catalog-draft", previous);
      }
    };
  },
  render: () => <CatalogEditor document={catalog} initialSelection={`products/${product.id}@${product.revision}`} />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingCatalogConsoleMessages });
    await userEvent.click(await canvas.findByRole("button", { name: (name) => name.endsWith(t.validateExport()) }));
    await expect(await canvas.findByText("products: missing fixed package reference")).toBeVisible();
    const json = canvas.getByRole("textbox", { name: t.json() });
    await userEvent.clear(json);
    await userEvent.click(json);
    await userEvent.paste(JSON.stringify(catalog));
    await expect(canvas.queryByText("products: missing fixed package reference")).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: (name) => name.endsWith(t.validateExport()) }));
    await expect(await canvas.findByText(t.valid())).toBeVisible();
    await expect(canvas.getByRole("button", { name: t.download() })).toBeEnabled();
  },
};
