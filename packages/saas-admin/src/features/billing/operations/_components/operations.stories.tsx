/** @aiPurpose Investigate reserved usage independently from settled debit and paginate each evidence stream without losing context. */
import type { ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { adminScene } from "../../../_components/scenarios/admin-scene.preview.tsx";
import { OperationDetailConsole } from "./operation-detail-console";
import { OperationsConsole } from "./operations-console";
import { operation, meter, observedAt, queryPage, grant, wallet } from "../../_components/scenarios/billing.fixture.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

const detail: ComponentProps<typeof OperationDetailConsole>["detail"] = {
  operation, meter, evaluatedAt: observedAt, businessAdapter: "not_connected",
  allocations: { ...queryPage([{ allocationId: "allocation-preview", operationId: operation.operationId, bucketId: "bucket-preview", amount: 20, consumed: 0, grant,
    bucket: { bucketId: "bucket-preview", grantId: grant.grantId, kind: "credit", definition: wallet, unit: wallet.unit.id, available: 80, held: 20, consumed: 0, expired: 0, reversed: 0, startsAt: grant.startsAt, expiresAt: grant.expiresAt, revoked: false } }]), nextCursor: "allocations-next" },
  events: { items: [], nextCursor: "events-next" },
  ledger: { items: [], nextCursor: "ledger-next" },
};
const meta = {
  title: "Admin/Billing/Usage operation evidence",
  component: OperationDetailConsole,
  subcomponents: { OperationsConsole },
  decorators: [adminScene],
  args: { detail, returnTo: "/admin/billing/operations?state=reconciliation_required", cursors: { eventsCursor: "events-current", ledgerCursor: "ledger-current" } },
  parameters: { docs: { description: { component: "An adapter has not reported actual usage. The reserved debit remains 20, actual usage remains unknown, and consumed allocation is the verified zero. No inferred settlement or business action is available." } } },
} satisfies Meta<typeof OperationDetailConsole>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ReconciliationAndIndependentCursors: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingAssetsConsoleMessages });
    const next = await canvas.findByRole("link", { name: t.nextAllocations() });
    const url = new URL(next.getAttribute("href")!, window.location.origin);
    await expect(url.searchParams.get("allocationsCursor")).toBe("allocations-next");
    await expect(url.searchParams.get("eventsCursor")).toBe("events-current");
    await expect(url.searchParams.get("ledgerCursor")).toBe("ledger-current");
    await expect(url.searchParams.get("back")).toBe("/admin/billing/operations?state=reconciliation_required");
    const raw = canvas.getByRole("button", { name: (name) => name.endsWith(t.rawEvidence()) });
    raw.focus();
    await userEvent.keyboard("{Enter}");
    await expect(raw).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(canvas.getByText(/"actualUsage": null/)).toBeVisible());
    const evidencePanel = canvas.getByText(/"actualUsage": null/).closest(".ant-collapse-content");
    if (!evidencePanel) {
      throw new Error("Expected raw operation evidence inside its Collapse content");
    }
    // The a11y hook must observe the opened panel after its opacity transition.
    await waitFor(async () => {
      await expect(evidencePanel).not.toHaveClass("ant-motion-collapse");
      await expect(getComputedStyle(evidencePanel).opacity).toBe("1");
    });
  },
};
export const SettledActualUsage: Story = {
  args: { detail: { ...detail, operation: { ...operation, state: "committed", actualUsage: 3, settledCharges: [{ ...operation.charges[0], amount: 6 }], evidence: "adapter-receipt-preview" }, allocations: queryPage([]) } },
};
export const ScopedOperationSearch: Story = {
  render: () => <OperationsConsole input={{ scope: { kind: "target", target: operation.target }, state: "reconciliation_required" }} page={queryPage([operation])} />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingAssetsConsoleMessages });
    const disclosure = canvasElement.querySelector<HTMLButtonElement>("button.billing-filter-disclosure");
    if (!disclosure) {
      throw new Error("Expected a keyboard-operable secondary filter button");
    }
    await expect(canvas.getByLabelText(t.businessOperation())).not.toBeVisible();
    disclosure.focus();
    await userEvent.keyboard("{Enter}");
    await expect(disclosure).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(canvas.getByLabelText(t.businessOperation())).toBeVisible());
    const field = canvas.getByLabelText(t.businessOperation());
    await userEvent.type(field, "fixture-draft");
    disclosure.focus();
    await userEvent.keyboard(" ");
    await expect(disclosure).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.getByLabelText(t.businessOperation())).not.toBeVisible();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(canvas.getByLabelText(t.businessOperation())).toHaveValue("fixture-draft"));
  },
};
