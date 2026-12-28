/** @aiPurpose Keep workspace URL sections and metadata grouping in one presentation contract. */
import type { ConfigVariableDiagnostic } from "@xsaas/app/config/contracts.ts";

export const CONFIG_SECTIONS = ["switches", "integrations", "infrastructure", "setup"] as const;
const INTEGRATION_GROUPS = new Set(["auth", "google", "github-auth", "oidc", "analytics", "turnstile", "billing", "email", "resources"]);

/** @aiPurpose Resolve metadata ownership for a deployment variable. @aiUsage Diagnostics grouping only. */
export function configVariableSection(variable: ConfigVariableDiagnostic): ConfigSection {
  const group = variable.definition.group;
  if (group === "features") {
    return "switches";
  }
  if (group === "setup") {
    return "setup";
  }
  return INTEGRATION_GROUPS.has(group) ? "integrations" : "infrastructure";
}

export type ConfigSection = typeof CONFIG_SECTIONS[number];
