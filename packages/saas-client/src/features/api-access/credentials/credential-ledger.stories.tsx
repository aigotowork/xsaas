/** @aiPurpose Demonstrate the shared credential row with verified and unverified client identities. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientSettingsConnectedAppsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { ClientVerificationBadge } from "@xsaas/saas-client/features/api-access/credentials/client-verification-badge.tsx";
import { CredentialLedger, CredentialRow } from "@xsaas/saas-client/features/api-access/credentials/credential-ledger.tsx";

const meta = {
  title: "Workspace/API access/Credential ledger",
  component: CredentialLedger,
  subcomponents: { CredentialRow, ClientVerificationBadge },
  args: { children: null },
  parameters: { docs: { description: { component: "Presentation-only ledger used by keys and connected apps. Fixture names are user-authored data; verification labels and empty-state copy use the host catalog. Revocation remains the caller's authorized operation." } } },
  render: () => <ConnectedClients />,
} satisfies Meta<typeof CredentialLedger>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Compare trusted and unverified client rows and their independently disclosed scopes. @aiUsage Both badge states remain visible to the accessibility addon. */
export const ConnectedApplications: Story = {
  async play({ canvasElement }) {
    await expect(within(canvasElement).getAllByRole("listitem")).toHaveLength(2);
    await expect(within(canvasElement).getAllByRole("heading", { level: 3 })).toHaveLength(2);
  },
};

/** @aiPurpose Show long identity content and both verification treatments in a second locale. @aiUsage Narrow-screen execution uses the host's mobile project. */
export const SpanishDark: Story = { ...ConnectedApplications, globals: { locale: "es", theme: "dark" } };

function ConnectedClients() {
  const t = useMessages(clientSettingsConnectedAppsMessages);
  return <CredentialLedger>
    <CredentialRow title="Reporting automation with a long user-assigned client name" titleBadge={<ClientVerificationBadge isVerified label={t.verifiedBadge()} />} scopes={API_SCOPE_NAMES.slice(0, 2)} facts={[t.grantedLabel({ date: "2026-01-01" }), null]} />
    <CredentialRow title={t.unknownApp()} titleBadge={<ClientVerificationBadge isVerified={false} label={t.unverifiedBadge()} />} scopes={[]} />
  </CredentialLedger>;
}
