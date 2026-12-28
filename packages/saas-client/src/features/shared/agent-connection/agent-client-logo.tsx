/** @aiPurpose Select the registered client identity while leaving physical artwork with the design system. */
import type { AgentClient } from "@xsaas/app/config/constants/agent-clients.ts";
import type { SemanticIcon } from "@xsaas/ui/assets/vectors/index.tsx";
import { ClaudeBrandMark, CursorBrandMark, CopilotBrandMark, GeminiBrandMark, OpenAiBrandMark, GrokBrandMark, OpencodeBrandMark } from "@xsaas/ui/assets/families/identity/index.ts";

const LOGO_SIZE = 16;
// Keyed on the registry's own ids, so a client added to `agent-clients.ts` without a mark here is
// a compile error rather than a silent fall back to initials.
const AGENT_CLIENT_LOGOS: Record<AgentClient["id"], SemanticIcon> = {
  "claude-code": ClaudeBrandMark,
  "claude-app": ClaudeBrandMark,
  chatgpt: OpenAiBrandMark,
  "codex-cli": OpenAiBrandMark,
  cursor: CursorBrandMark,
  vscode: CopilotBrandMark,
  antigravity: GeminiBrandMark,
  grok: GrokBrandMark,
  opencode: OpencodeBrandMark,
};

/** @aiPurpose Render the configured client identity mark.
 * @aiUsage Pass a supported agent client descriptor from application composition. */
export function AgentClientLogo({ client }: { client: AgentClient }) {
  const Logo = AGENT_CLIENT_LOGOS[client.id];

  return (
    <span
      aria-hidden
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-muted font-mono text-[10px] font-semibold text-foreground"
    >
      {Logo ? <Logo size={LOGO_SIZE} title={client.name} /> : client.initials}
    </span>
  );
}
