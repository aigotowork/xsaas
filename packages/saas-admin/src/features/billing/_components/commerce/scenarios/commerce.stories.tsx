/** @aiPurpose Demonstrate independent purchase/payment/delivery evidence and bounded commerce searches. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { CommerceRecordDialog } from "../record-dialog";
import { BillingQueryFilter } from "../../query-filter";
import { CommerceCollection } from "../collection";
import { PurchaseDetail } from "../purchase-detail";
import { FulfillmentDetail } from "../fulfillment-detail";
import { CommerceFilters } from "../filters";
import { PurchasesTable } from "../purchases-table";
import { SubscriptionsTable } from "../subscriptions-table";
import { FulfillmentsTable } from "../fulfillments-table";
import { CommerceStatus, CoverageNotice, CursorNavigation, JsonEvidence, TargetLink, CommerceReadError } from "../common";
import { purchase, payment, fulfillment, subscription, queryPage, target } from "../../scenarios/billing.fixture.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { adminScene } from "../../../../_components/scenarios/admin-scene.preview.tsx";

const meta = {
  title: "Admin/Billing/Commerce investigation",
  component: CommerceCollection,
  subcomponents: { BillingQueryFilter, CommerceRecordDialog, PurchaseDetail, FulfillmentDetail, CommerceFilters, PurchasesTable, SubscriptionsTable, FulfillmentsTable, CommerceStatus, CoverageNotice, CursorNavigation, JsonEvidence, TargetLink, CommerceReadError },
  decorators: [adminScene],
  args: { kind: "purchases", query: {}, page: queryPage([purchase]) },
  parameters: { docs: { description: { component: "Synthetic authorized query projections, never Stripe reads or writes. Purchase payment, review, actual grant and current access remain separate. Native a11y scans the final state at both host widths." } } },
} satisfies Meta<typeof CommerceCollection>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PaidPurchaseAwaitingDelivery: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("button", { name: purchase.purchase.id })).toBeVisible();
    await expect(canvas.getByText(purchase.purchase.productRef.id + "@" + purchase.purchase.productRef.revision)).toBeVisible();
  },
};

export const PurchaseFacts: Story = {
  render: () => <PurchaseDetail record={purchase} payments={queryPage([payment])} effects={queryPage([fulfillment])} pathname={`/admin/billing/purchases/${purchase.purchase.id}`} query={{ paymentCursor: "payment-page", fulfillmentCursor: "effect-page" }} />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingCommerceConsoleMessages });
    await expect(await canvas.findByText(payment.id)).toBeVisible();
    const effectLink = canvas.getByRole("button", { name: fulfillment.id });
    await expect(effectLink).toHaveAttribute("aria-haspopup", "dialog");
    const paymentNext = canvas.getAllByRole("link", { name: t.firstPage() })[0];
    const href = new URL(paymentNext.getAttribute("href")!, window.location.origin);
    await expect(href.searchParams.has("paymentCursor")).toBe(false);
    await expect(href.searchParams.get("fulfillmentCursor")).toBe("effect-page");
    const evidence = canvas.getAllByRole("button", { name: (name) => name.endsWith(t.json()) }).at(-1)!;
    evidence.focus();
    await userEvent.keyboard("{Enter}");
    await expect(evidence).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(canvas.getByText(/"paymentProcessingPending": false/)).toBeVisible());
    await waitFor(() => expect(canvasElement.getAnimations({ subtree: true }).filter((animation) => animation.playState === "running")).toHaveLength(0));
  },
};

export const RetryWaitingOriginalFulfillment: Story = {
  render: () => <FulfillmentDetail record={fulfillment} attempts={queryPage([])} query={{}} pathname={`/admin/billing/fulfillments/${fulfillment.id}`} actorId="staff-preview" initialRequestKey="retry-original-key" />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingCommerceConsoleMessages });
    await expect(await canvas.findByRole("form", { name: t.retry() })).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: t.requestKey() })).toHaveValue("retry-original-key");
    await expect(canvas.getByRole("link", { name: purchase.purchase.id })).toBeVisible();
  },
};

export const LegacySubscriptionIsNotNativePurchase: Story = {
  args: { kind: "subscriptions", page: queryPage([subscription]) },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText(subscription.subscriptionId)).toBeVisible();
    await expect(canvas.queryByRole("link", { name: purchase.purchase.id })).not.toBeInTheDocument();
  },
};

export const DeliveryCollection: Story = { args: { kind: "fulfillments", page: queryPage([fulfillment]) }, async play({ canvasElement }) {
  await expect(await within(canvasElement).findByRole("button", { name: fulfillment.id })).toBeVisible();
} };
export const EmptyStoredFacts: Story = { args: { page: queryPage([]) } };
export const FailedReadIsNotEmpty: Story = { args: { page: null, error: "read" }, async play({ canvasElement }) {
  await expect((await within(canvasElement).findAllByRole("alert")).length).toBeGreaterThan(0);
} };
export const InvalidScope: Story = { args: { page: null, error: "input", query: { scope: "target", workspaceId: target.workspaceId, resourceKind: target.resource.kind } } };
export const DarkFacts: Story = { ...PurchaseFacts, globals: { theme: "dark" } };

export const QuickPurchaseInspection: Story = {
  render: () => <CommerceRecordDialog kind="purchase" record={purchase} returnTo="/admin/billing/purchases?status=paid" />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const keyboard = "__vitest_browser__" in globalThis ? (await import("vitest/browser")).userEvent : userEvent;
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingCommerceConsoleMessages });
    const trigger = canvas.getByRole("button", { name: purchase.purchase.id });
    trigger.focus();
    await keyboard.keyboard("{Enter}");
    const dialog = await page.findByRole("dialog", { name: t.recordDetails() });
    await waitFor(() => expect(dialog).toBeVisible());
    await expect(within(dialog).getByText(t.fixedPrice())).toBeVisible();
    await expect(within(dialog).queryByText(/"paymentProcessingPending"/)).not.toBeInTheDocument();
    await expect(within(dialog).getByRole("link", { name: t.openInvestigation() })).toHaveAttribute("href", expect.stringContaining("returnTo="));
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    await keyboard.keyboard("{Escape}");
    await waitFor(() => expect(dialog).not.toBeVisible());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};

export const LegacySubscriptionInspection: Story = {
  render: () => <CommerceRecordDialog kind="subscription" record={{ ...subscription, providerScope: null }} returnTo="/admin/billing/subscriptions" />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingCommerceConsoleMessages });
    await userEvent.click(within(canvasElement).getByRole("button", { name: subscription.subscriptionId }));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: t.recordDetails() });
    await waitFor(() => expect(dialog).toBeVisible());
    await expect(within(dialog).getByText(t.scopeUnknown())).toBeVisible();
    await expect(within(dialog).queryByRole("link", { name: t.openInvestigation() })).not.toBeInTheDocument();
  },
};
