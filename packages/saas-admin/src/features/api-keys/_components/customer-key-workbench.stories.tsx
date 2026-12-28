/** @aiPurpose Inspect live, disabled, historical, unavailable and audit states of the real customer-key workspace. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { adminCustomerApiKeyQuerySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminCustomerApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { CustomerKeyWorkbench } from "./customer-key-workbench";
import { CustomerKeyFilters } from "./customer-key-filters";
import { CustomerKeyResults } from "./customer-key-results";
import { CustomerKeyAudit } from "./customer-key-audit";
import { adminScene } from "../../_components/scenarios/admin-scene.preview.tsx";
import { sceneCustomerKey, sceneKeyWorkspace } from "../../_components/scenarios/admin-data.fixture.ts";

const query = adminCustomerApiKeyQuerySchema.parse({});
const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminCustomerApiKeysMessages });
const audit = { keyId: sceneCustomerKey.id, events: [], totalCount: 0, page: 1, pageSize: 20 };
const onFilter = fn();
const meta = {
  title: "Admin/Credentials/Customer key workbench",
  component: CustomerKeyWorkbench,
  subcomponents: { CustomerKeyFilters, CustomerKeyResults, CustomerKeyAudit },
  decorators: [adminScene], globals: { locale: DEFAULT_LOCALE },
  args: { query, workspace: sceneKeyWorkspace, invalid: false },
  parameters: { docs: { description: { component: "Native DTOs drive the production composition. Router calls stay in Storybook's navigation mock. No key store is queried; mutation scenes live with the shared ledger." } } },
} satisfies Meta<typeof CustomerKeyWorkbench>;
export default meta;
type Story = StoryObj<typeof meta>;

export const LiveKeys: Story = {};
export const NoKeys: Story = { args: { workspace: { ...sceneKeyWorkspace, items: [], totalCount: 0 } } };
export const Disabled: Story = { args: { workspace: { ...sceneKeyWorkspace, featureState: "disabled" } }, globals: { theme: "dark" } };
export const Unavailable: Story = { args: { workspace: null } };
export const InvalidScope: Story = { args: { workspace: null, invalid: true } };
export const HistoryIsReadOnly: Story = {
  args: { query: { ...query, view: "history" }, workspace: { ...sceneKeyWorkspace, items: [{ ...sceneCustomerKey, status: "revoked", revokedAt: sceneCustomerKey.createdAt }] } },
  async play({ canvasElement }) {
    await expect(within(canvasElement).getByRole("button", { name: t.revoke() })).toBeDisabled();
  },
};
export const ApplyOwnerFilter: Story = {
  render: () => <CustomerKeyFilters query={query} onFilter={onFilter} />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("textbox", { name: t.userId() }), "scene-user");
    await userEvent.click(canvas.getByRole("button", { name: t.filter() }));
    await expect(onFilter).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "scene-user" }),
      expect.objectContaining({ type: "submit", defaultPrevented: true }),
    );
  },
};
export const EmptyAudit: Story = { render: () => <CustomerKeyAudit audit={audit} onClose={fn()} onPage={fn()} /> };
export const AuditEvent: Story = {
  render: () => <CustomerKeyAudit audit={{ ...audit, totalCount: 1, events: [{
    id: "scene-audit", keyId: sceneCustomerKey.id, userId: sceneCustomerKey.userId, teamId: sceneCustomerKey.teamId,
    keyName: sceneCustomerKey.name, keyPrefix: sceneCustomerKey.keyPrefix, last4: sceneCustomerKey.last4,
    keyCreatedAt: "2030-06-15T12:00:00Z", keyExpiresAt: null, occurredAt: "2030-06-16T12:00:00Z",
    event: "revoked", actorKind: "admin", actorId: "scene-operator", reason: "Credential rotation review",
    beforeScopes: sceneCustomerKey.scopes, afterScopes: [],
  }] }} onClose={fn()} onPage={fn()} />,
};
