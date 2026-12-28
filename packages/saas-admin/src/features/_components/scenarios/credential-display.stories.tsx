/** @aiPurpose Document endpoints and account/team/unknown scope disclosure using the real credential components. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { AdminCredentialScopes } from "../api/admin-credential-scopes";
import { AdminApiDocumentCard, AdminApiEndpointsCard } from "../api/admin-api-endpoints";
import { adminScene } from "./admin-scene.preview.tsx";
import { sceneTeamId } from "./admin-data.fixture.ts";

const meta = {
  title: "Admin/Credentials/Endpoints and scope disclosure",
  component: AdminCredentialScopes,
  subcomponents: { AdminApiDocumentCard, AdminApiEndpointsCard },
  decorators: [adminScene],
  args: { scopes: ["teams:read", "members:read"] },
  parameters: { docs: { description: { component: "Masked credential metadata only. Expand the production scope catalog; links point to reserved example destinations and are never followed by play." } } },
} satisfies Meta<typeof AdminCredentialScopes>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AccountGrant: Story = {
  args: { scopes: ["profile:read", "api-keys:write", "teams:read"] },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button");
    await userEvent.click(trigger);
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(canvas.getByText("api-keys:write")).toBeVisible());
    // Portable stories pause animations before axe; inspect the fully opened disclosure.
    const panel = canvas.getByText("api-keys:write").closest(".ant-collapse-content");
    await expect(panel).not.toBeNull();
    await waitFor(async () => {
      await expect(panel).not.toHaveClass("ant-motion-collapse");
      await expect(panel?.getAnimations({ subtree: true }).some((animation) => animation.playState === "running")).toBe(false);
    });
  },
};
export const TeamGrant: Story = { args: { teamId: sceneTeamId } };
export const NoScopes: Story = { args: { scopes: [] } };
export const RetainedUnknownScope: Story = {
  args: { scopes: ["retired:read"], descriptions: { "retired:read": "Retained legacy permission" } },
  globals: { theme: "dark" },
};
export const InternalEndpoints: Story = {
  render: () => <div className="grid gap-4">
    <AdminApiEndpointsCard endpoints={{ rest: "https://console.example.test/api/admin/v1", mcp: "https://console.example.test/mcp/admin" }} />
    <AdminApiDocumentCard url="https://console.example.test/docs/admin-api" />
  </div>,
  async play({ canvasElement }) {
    for (const link of within(canvasElement).getAllByRole("link")) {
      await expect(link).toHaveAttribute("href", expect.stringContaining("https://console.example.test/"));
    }
  },
};
