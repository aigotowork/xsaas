/** @aiPurpose Demonstrate registry-driven agent setup, safe placeholders, copying and highlighting fallback. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, spyOn, userEvent, within } from "storybook/test";
import { API_KEY_PLACEHOLDER, AGENT_CLIENTS, getAgentClientsForFlavor, getAgentClientSnippet, getMcpEndpointUrl, renderAgentClientSnippet } from "@xsaas/app/config/constants/agent-clients.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientMcpMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { AgentClientLogo } from "@xsaas/saas-client/features/shared/agent-connection/agent-client-logo.tsx";
import { ConnectAgentGuide } from "@xsaas/saas-client/features/shared/agent-connection/connect-agent-guide.tsx";
import { HighlightedCode } from "@xsaas/saas-client/features/shared/agent-connection/highlighted-code.tsx";

const meta = {
  title: "Workspace/API access/Agent connection",
  component: ConnectAgentGuide,
  subcomponents: { AgentClientLogo, HighlightedCode },
  parameters: { docs: { description: { component: "Real client registry and snippet renderer. Clipboard writes are local spies; no client command, OAuth redirect or external request is executed. URLs and client names come from the fork's registry." } } },
  beforeEach() {
    const clipboard = spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    return () => clipboard.mockRestore();
  },
} satisfies Meta<typeof ConnectAgentGuide>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Switch authentication flavor and copy the registry's actual setup snippet. @aiUsage Leaves the API-key instructions visible for the host accessibility scan. */
export const OAuthToApiKey: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientMcpMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("tab", { name: t.oauthTab() })).toHaveAttribute("aria-selected", "true");
    const apiKeyTab = canvas.getByRole("tab", { name: t.apiKeyTab() });
    apiKeyTab.focus();
    await userEvent.keyboard("{Enter}");
    await expect(apiKeyTab).toHaveAttribute("aria-selected", "true");
    const panel = canvas.getByRole("tabpanel", { name: t.apiKeyTab() });
    await expect(within(panel).getByText(t.placeholderNote({ placeholder: API_KEY_PLACEHOLDER }))).toBeVisible();
    const clients = getAgentClientsForFlavor("api-key");
    await expect(within(panel).getAllByRole("link", { name: t.clientDocs() })).toHaveLength(clients.length);
    const firstClient = clients[0];
    if (!firstClient) {
      throw new Error("Agent setup requires a registered API-key client");
    }
    const snippet = getAgentClientSnippet({ client: firstClient, authFlavor: "api-key" });
    if (!snippet) {
      throw new Error("Registered client must provide its advertised snippet");
    }
    const copy = within(panel).getAllByRole("button", { name: t.copySnippet() })[0];
    await userEvent.click(copy);
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(renderAgentClientSnippet({ snippet, mcpUrl: getMcpEndpointUrl() }));
    copy.focus();
    await userEvent.tab({ shift: true });
    await expect(within(panel).getByRole("region", { name: firstClient.name })).toHaveFocus();
  },
};

/** @aiPurpose Render translated connection chrome with shared dark tokens. @aiUsage Uses the same registry and tab interaction in Chinese. */
export const ChineseDark: Story = { ...OAuthToApiKey, globals: { locale: "zh", theme: "dark" } };

/** @aiPurpose Expose every registered client mark with its real identity. @aiUsage The adjacent registry name labels the decorative logo. */
export const ClientIdentities: Story = {
  render: () => <ul className="flex flex-col gap-3 p-4">{AGENT_CLIENTS.map((client) => <li key={client.id} className="flex items-center gap-2"><AgentClientLogo client={client} /><span>{client.name}</span></li>)}</ul>,
};

/** @aiPurpose Preserve code literally when a grammar is unavailable. @aiUsage Shows the same production highlighter for supported JSON and unregistered grammar. */
export const CodeFallback: Story = {
  render: () => <div className="flex flex-col gap-4 p-4"><pre tabIndex={0} className="overflow-x-auto"><HighlightedCode code={JSON.stringify({ endpoint: getMcpEndpointUrl() }, null, 2)} language="json" /></pre><pre tabIndex={0} className="overflow-x-auto"><HighlightedCode code={API_KEY_PLACEHOLDER} language="unregistered-preview-language" /></pre></div>,
  async play({ canvasElement }) {
    await expect(within(canvasElement).getByText(API_KEY_PLACEHOLDER)).toHaveTextContent(API_KEY_PLACEHOLDER);
  },
};
