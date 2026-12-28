/** @aiPurpose Show collapsed grants, audience summaries and retained unknown scopes using the real catalog. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { API_SCOPE_NAMES, TEAM_KEY_SCOPES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { ApiScopeDisclosure } from "@xsaas/saas-client/features/api-access/scopes/api-scope-disclosure.tsx";
import { ApiScopeGrid } from "@xsaas/saas-client/features/api-access/scopes/api-scope-grid.tsx";

const meta = {
  title: "Workspace/API access/Granted scopes",
  component: ApiScopeDisclosure,
  subcomponents: { ApiScopeGrid },
  args: { scopes: API_SCOPE_NAMES },
  parameters: { docs: { description: { component: "Read-only credential reach. The public catalog owns ordering and audience; unknown historical scopes remain visible. No authorization is performed by these presentation components." } } },
} satisfies Meta<typeof ApiScopeDisclosure>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Expand and collapse the full grant list by keyboard. @aiUsage Keeps the expanded grid available for accessibility scanning. */
export const FullAccountAccess: Story = {
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button");
    trigger.focus();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await userEvent.keyboard("{Enter}");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getAllByRole("listitem")).toHaveLength(args.scopes.length);
    await userEvent.keyboard("{Enter}");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await userEvent.keyboard("{Enter}");
  },
};

/** @aiPurpose Describe full team reach relative to the team audience. @aiUsage Account-only grants are absent by the native catalog. */
export const TeamAccess: Story = { ...FullAccountAccess, args: { scopes: TEAM_KEY_SCOPES, teamId: "team-preview" } };

/** @aiPurpose Explain a credential that currently grants nothing. @aiUsage Empty scopes remain inspectable without inventing an operation. */
export const NoAccess: Story = { args: { scopes: [] } };

/** @aiPurpose Keep historical and caller-described scopes readable. @aiUsage Uses the actual grid fallback and caller description contract. */
export const RetainedScopes: Story = {
  render: () => <ApiScopeGrid scopes={[API_SCOPE_NAMES[0], "retired:read", "extension:inspect"]} descriptions={{ "extension:inspect": "Fixture extension scope description" }} />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Fixture extension scope description")).toBeVisible();
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3);
  },
};

/** @aiPurpose Exercise expanded scope descriptions in Spanish and dark mode. @aiUsage Reuses the same production disclosure interaction. */
export const SpanishDark: Story = { ...FullAccountAccess, globals: { locale: "es", theme: "dark" } };
