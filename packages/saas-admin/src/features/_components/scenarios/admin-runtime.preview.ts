/** @aiPurpose Substitute only the native cookie HTTP reads used by account and workspace scenes. */
import { fn } from "storybook/test";
import type { browserActionClient as NativeBrowserClient } from "@xsaas/app/generated/browser/client.ts";

/** @aiPurpose Preserve generated inputs, cancellation options and native DTOs in isolated scenes. @aiUsage The Storybook resolver injects this subset only into its owning read components. */
export const browserActionClient = {
  getAdminUserCredentials: fn<typeof NativeBrowserClient.getAdminUserCredentials>(),
  getAdminUserAuthenticationMethods: fn<typeof NativeBrowserClient.getAdminUserAuthenticationMethods>(),
  listAdminUserSessions: fn<typeof NativeBrowserClient.listAdminUserSessions>(),
  getAdminUserIdentityDiagnostics: fn<typeof NativeBrowserClient.getAdminUserIdentityDiagnostics>(),
  getAdminUserBanState: fn<typeof NativeBrowserClient.getAdminUserBanState>(),
  getAdminTeamSections: fn<typeof NativeBrowserClient.getAdminTeamSections>(),
};

/** @aiPurpose Reject unconfigured HTTP reads and prevent scene-to-scene result reuse. @aiUsage The existing global Admin preview setup invokes this before story-specific setup. */
export function resetAdminRuntime() {
  for (const read of Object.values(browserActionClient)) {
    read.mockReset().mockRejectedValue(new Error("Unconfigured Admin browser read"));
  }
}
