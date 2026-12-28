/** @aiPurpose Demonstrate the real settings-side agent guide without retaining or issuing a secret. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { API_KEY_PLACEHOLDER, getMcpEndpointUrl } from "@xsaas/app/config/constants/agent-clients.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientMcpMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { McpConnectSection } from "@xsaas/saas-client/features/settings/api-mcp/_components/mcp-connect-section.tsx";

const meta = {
  title: "Workspace/API access/MCP settings",
  component: McpConnectSection,
  parameters: { docs: { description: { component: "Actual settings card and agent guide. The endpoint comes from configuration, every API-key snippet uses the public placeholder and links remain documentation boundaries. No service is contacted." } } },
} satisfies Meta<typeof McpConnectSection>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Move from OAuth setup to placeholder-based key instructions within settings. @aiUsage Leaves the selected instruction panel open for accessibility scanning. */
export const ConnectWithPlaceholder: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientMcpMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText(getMcpEndpointUrl(), { exact: true })[0]).toBeVisible();
    await userEvent.click(canvas.getByRole("tab", { name: t.apiKeyTab() }));
    await expect(canvas.getByText(t.placeholderNote({ placeholder: API_KEY_PLACEHOLDER }))).toBeVisible();
    await expect(canvas.getByRole("tab", { name: t.apiKeyTab() })).toHaveAttribute("aria-selected", "true");
  },
};

/** @aiPurpose Keep MCP instructions operable with translated copy and dark tokens. @aiUsage Reuses the same settings composition in Chinese. */
export const ChineseDark: Story = { ...ConnectWithPlaceholder, globals: { locale: "zh", theme: "dark" } };
