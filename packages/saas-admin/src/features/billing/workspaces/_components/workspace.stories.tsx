/** @aiPurpose Explain exact current balances, historical source grain and deliberate staff command disclosure. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { adminScene } from "../../../_components/scenarios/admin-scene.preview.tsx";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { AssetDirectory } from "./asset-directory";
import { CurrentAssetsPanel } from "./current-assets";
import { ResourceSources } from "./resource-sources";
import { BillingHistoryFilters } from "./history-filters";
import { BillingHistoryTable } from "./history-table";
import { AssetActions } from "./asset-actions";
import { GrantForm } from "./grant-form";
import { AdjustmentForm } from "./adjustment-form";
import { RevokeGrantForm } from "./recovery-form";
import { CommandFields, BillingTargetField, BillingExpiryField } from "./command-fields";
import { target, observedAt, queryPage, wallet, packageDefinition, grant, fulfillment, manualEffect } from "../../_components/scenarios/billing.fixture.ts";
import { previewBillingGrantAction, executeBillingGrantAction, adjustBillingCreditsAction, revokeBillingGrantAction } from "../../_components/scenarios/admin-billing.actions.preview.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminBillingMessages, clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

const meta = {
  title: "Admin/Billing/Workspace assets and commands",
  component: GrantForm,
  subcomponents: { AssetDirectory, CurrentAssetsPanel, ResourceSources, BillingHistoryFilters, BillingHistoryTable, AssetActions, AdjustmentForm, RevokeGrantForm, CommandFields, BillingTargetField, BillingExpiryField },
  args: { target, packages: [packageDefinition], initialRequestKey: "grant-original-key", now: observedAt },
  decorators: [adminScene],
  beforeEach() {
    const key = `billing-admin-grant:${target.workspaceId}:${target.resource.kind}:${target.resource.id}`;
    const previous = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    previewBillingGrantAction.mockReset().mockImplementation(async (input) => ({ data: { effects: [{ ...manualEffect, target: input.target, startsAt: input.startsAt, expiresAt: input.expiresAt, reason: input.reason }] } }));
    executeBillingGrantAction.mockReset().mockResolvedValue({ data: { fulfillments: [{ ...fulfillment, effect: manualEffect, status: "succeeded", grantId: grant.grantId }] } });
    adjustBillingCreditsAction.mockReset().mockResolvedValue({ serverError: { code: "billing_insufficient_balance", message: "Adjustment exceeds available credits" } });
    revokeBillingGrantAction.mockReset().mockResolvedValue({ data: { grantId: grant.grantId, reversed: 80, held: 20, consumed: 0, requiresReview: true } });
    return () => {
      if (previous === null) {
        sessionStorage.removeItem(key);
      } else {
        sessionStorage.setItem(key, previous);
      }
    };
  },
  parameters: { docs: { description: { component: "Fixed native inputs with typed preview Actions. Preview invalidates on edits. Current available, held and consumed balances are independent of historical source grants; synthetic forms never mutate D1." } } },
} satisfies Meta<typeof GrantForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PreviewExecuteExactInputs: Story = {
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingMessages });
    const reason = await canvas.findByRole("textbox", { name: t.reason() });
    await userEvent.type(reason, "Restore the verified allowance");
    await userEvent.click(canvas.getByRole("button", { name: t.preview() }));
    await userEvent.click(await canvas.findByRole("button", { name: t.executeGrant() }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(fulfillment.id);
    await expect(executeBillingGrantAction.mock.calls[0]).toEqual(previewBillingGrantAction.mock.calls[0]);
    await userEvent.type(reason, " after review");
    await expect(canvas.queryByRole("button", { name: t.executeGrant() })).not.toBeInTheDocument();
  },
};
export const NoReleasedPackages: Story = { args: { packages: [] } };
export const AdjustmentRefusalPreservesIdentity: Story = {
  render: () => <AdjustmentForm target={target} wallets={[wallet]} initialRequestKey="adjust-original-key" />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingMessages });
    await userEvent.type(await canvas.findByRole("textbox", { name: t.reason() }), "Correct the original allowance");
    const amount = canvas.getByRole("spinbutton", { name: t.amount() });
    await userEvent.clear(amount);
    await userEvent.type(amount, "-100");
    await userEvent.click(canvas.getByRole("button", { name: t.adjust() }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Adjustment exceeds available credits");
    await expect(canvas.getByRole("textbox", { name: t.requestKey() })).toHaveValue("adjust-original-key");
  },
};
export const RevokeUnusedRemainder: Story = {
  render: () => <RevokeGrantForm target={target} grantId={grant.grantId} initialRequestKey="revoke-original-key" />,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingMessages });
    await userEvent.type(await canvas.findByRole("textbox", { name: t.reason() }), "Revoke only the unused portion");
    await userEvent.click(canvas.getByRole("button", { name: t.revoke() }));
    await expect(await canvas.findByRole("status")).toHaveTextContent('"held": 20');
    await expect(revokeBillingGrantAction).toHaveBeenCalledWith(expect.objectContaining({ target, grantId: grant.grantId, requestKey: "revoke-original-key" }));
  },
};
export const CurrentBalanceAndSourceDisclosure: Story = {
  render: () => <CurrentAssetsPanel assets={{ target, evaluatedAt: observedAt, definitions: [], summary: { target, entitlements: [], grants: [] }, balances: [{ kind: "credit", definition: wallet, unit: wallet.unit.id, available: 80, held: 20, consumed: 0, nextExpiry: grant.expiresAt }], persistedSources: [grant], resourcePresentation: "not_connected", recovery: "exact_target_on_read" }} requestKeys={{}} />,
};
export const HistoricalGrantWithContextualAction: Story = {
  render: () => <><BillingHistoryFilters workspaceId={target.workspaceId} input={{ view: "grants", resourceKind: target.resource.kind, resourceId: target.resource.id }} /><BillingHistoryTable history={{ view: "grants", items: [grant], nextCursor: "grant-next" }} workspaceId={target.workspaceId} input={{ view: "grants" }} requestKeys={{ [grant.grantId]: "revoke-history-key" }} /></>,
};
export const WorkspaceIncludingResourceSources: Story = { render: () => <ResourceSources workspaceId={target.workspaceId} page={queryPage([grant])} /> };
export const CustomerDirectory: Story = { render: () => <AssetDirectory input={{ kind: "shared" }} page={queryPage([{ id: target.workspaceId, name: "Research workspace", slug: "research-preview", kind: "shared", personalOwnerId: null, createdAt: observedAt }])} /> };
export const CommandsStayLocallyDisclosed: Story = {
  render: (args) => <AssetActions><GrantForm {...args} /></AssetActions>,
  async play({ canvasElement, globals }) {
    const canvas = within(canvasElement);
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminBillingAssetsConsoleMessages });
    const trigger = await canvas.findByRole("button", { name: t.manualActions() });
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "true"));
    await waitFor(() => expect(canvas.getAllByRole("textbox")[0]).toBeVisible());
  },
};
