/** @aiPurpose Adapt pure configuration metadata to setup guidance and explicit synchronization. */
import { setupFinding, setupInputError } from "./report.ts";
import type { ConfigEnvironment, ConfigVariableDefinition } from "@xsaas/app/config/contracts.ts";
import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { resolveConfig } from "@xsaas/app/config/resolve.ts";
import type { SetupChanges } from "./contracts.ts";
import { resolveApplicationContext } from "../application/context.mjs";

const BILLING_CATALOG = resolveApplicationContext().billingCatalog === true;

export function selectSetupTurnstile({ environment, vars }: { environment: ConfigEnvironment; vars?: Record<string, string> }): boolean {
  const value = environment.FEATURE_TURNSTILE_ENABLED?.trim() || vars?.FEATURE_TURNSTILE_ENABLED;
  if (value !== "true" && value !== "false") {
    throw setupInputError("Select FEATURE_TURNSTILE_ENABLED=true or false explicitly in the selected host configuration before setup; an omitted declaration does not establish installed authentication capabilities.");
  }
  return value === "true";
}

/** @aiPurpose Report Analytics configuration without exposing values. @aiUsage Compose into setup inspection and plan; no Google or deployed-secret verification occurs. */
export function inspectSetupAnalytics({ environment }: { environment: ConfigEnvironment }): Pick<SetupChanges, "messages" | "manualActions" | "findings"> & { workerVariableNames: string[] } {
  const { analytics, resources, issues } = resolveConfig({ environment });
  const workerVariableNames = getConfigDefinitions().filter((definition) =>
    isAnalyticsSetupDefinition(definition) && definition.setupSync && definition.destinations.includes("worker-var") && Boolean(environment[definition.name]?.trim())).map((definition) => definition.name);
  const messages = [
    `Analytics deployment switch: ${analytics.enabled ? "on" : "off (default false)"}; configuration does not prove collection.`,
    `Analytics browser: ${analytics.browserEnabled ? "configured to attempt after deployment and explicit consent" : analytics.enabled ? "missing a valid Measurement ID" : "disabled"}.`,
    `Analytics server (local inputs): ${analytics.serverEnabled ? "configured to attempt; deployed Worker secret not verified" : analytics.enabled ? "unavailable; browser-only collection is supported without the MP secret" : "disabled"}.`,
    `Analytics report links: ${resources.analyticsPropertyId ? "optional numeric Property ID configured" : "optional Property ID absent; links open the service"}.`,
    "Analytics setup does not inspect Google resources, verify credential pairing or prove ingestion. Guide: docs/analytics/setup.md.",
  ];
  const findings = [setupFinding({ code: "analytics.notice" })];
  const manualActions: string[] = [];
  if (analytics.enabled && !analytics.browserEnabled) {
    findings.push(setupFinding({ code: "analytics.measurement", kind: "manual" }));
    manualActions.push(`Supply GOOGLE_ANALYTICS_MEASUREMENT_ID for the intended Web stream, or explicitly set FEATURE_ANALYTICS_ENABLED=false to keep collection off. ${describeSetupVariable("GOOGLE_ANALYTICS_MEASUREMENT_ID")}`);
  }
  if (issues.some((issue) => issue.key === "GOOGLE_ANALYTICS_API_SECRET" && issue.reason === "invalid")) {
    findings.push(setupFinding({ code: "analytics.secret", kind: "manual" }));
    manualActions.push(`Replace the invalid GOOGLE_ANALYTICS_API_SECRET privately, or remove it for browser-only collection. ${describeSetupVariable("GOOGLE_ANALYTICS_API_SECRET")}`);
  }
  if (analytics.enabled || environment.GOOGLE_ANALYTICS_API_SECRET?.trim()) {
    messages.push("Optional server delivery: manually add GOOGLE_ANALYTICS_API_SECRET from the same Web stream as a Secret in the confirmed Worker's Settings → Variables and Secrets. Local presence is not remote provisioning; setup never uploads this credential to Worker or GitHub. Browser-only collection does not require it.");
  }
  return { messages, manualActions, workerVariableNames, findings };
}

/**
 * @aiPurpose Select only declared automatic setup destinations.
 * @aiUsage Pass composed provider inputs, never arbitrary public prefixes.
 */
export function selectSetupEnvironment({ environment, destination }: { environment: ConfigEnvironment; destination: ConfigVariableDefinition["destinations"][number] }): Record<string, string> {
  const entries: [string, string][] = [];
  const { issues } = resolveConfig({ environment });
  for (const definition of getConfigDefinitions({ priceKeys: Object.keys(environment) })) {
    if (definition.group === "billing" && !BILLING_CATALOG) {
      continue;
    }
    const value = environment[definition.name];
    if (!definition.setupSync || !definition.destinations.includes(destination) || !value?.trim()) {
      continue;
    }
    if (definition.validation === "boolean" && issues.some((issue) => issue.key === definition.name && issue.reason === "invalid")) {
      throw setupInputError(`${definition.name} must be true or false. ${definition.requirement}.`);
    }
    if (isAnalyticsSetupDefinition(definition) && issues.some((issue) => issue.key === definition.name && issue.reason === "invalid")) {
      throw setupInputError(`${definition.name} is invalid. ${describeSetupVariable(definition.name)}`);
    }
    entries.push([definition.name, definition.validation === "boolean" || isAnalyticsSetupDefinition(definition) ? value.trim() : value]);
  }
  return Object.fromEntries(entries);
}

/**
 * @aiPurpose Read canonical input guidance.
 * @aiUsage Use setup or credential names declared by core, including dynamic price names.
 */
export function getSetupDefinition(name: string): ConfigVariableDefinition {
  const definition = getConfigDefinitions({ priceKeys: [name] }).find((item) => item.name === name);
  if (!definition) {
    throw new Error(`No configuration definition exists for ${name}.`);
  }
  return definition;
}

/**
 * @aiPurpose Explain an input without reading its value.
 * @aiUsage Provider prompts may add labels and accepted key prefixes.
 */
export function describeSetupVariable(name: string): string {
  const definition = getSetupDefinition(name);
  return `${definition.description} ${definition.requirement}。来源：${definition.source}。目标：${definition.destinations.join(", ")}；生效：${definition.activation}。${definition.notes.join(" ")}`;
}

/** @aiPurpose Identify Analytics-owned setup inputs from canonical metadata. @aiUsage Include report identity and manual secrets when isolating a copied project. */
export function isAnalyticsSetupDefinition(definition: ConfigVariableDefinition): boolean {
  return definition.group === "analytics" || definition.validation === "ga-property-id";
}
