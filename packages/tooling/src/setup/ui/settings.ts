import { resolveApplicationContext } from "../../application/context.mjs";
/** @aiPurpose Read and edit supported local configuration without exporting secrets or contacting providers. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse, type ParseError } from "jsonc-parser";

import type { ConfigEnvironment, ConfigVariableDefinition } from "@xsaas/app/config/contracts.ts";
import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { setupSettingsRevealSchema, setupSettingsUpdateSchema } from "@xsaas/saas-server/contracts/schemas/setup-settings.schema.ts";
import { upsertEnvVars } from "../../utils/env-file.mjs";
import { getSetupPriceKeys } from "../billing.ts";
import { isSetupProxyValue, readSetupLocalEnvironment, SETUP_PROXY_NAMES } from "../environment.ts";
import type { EnvironmentSetting, EnvironmentSettingsRequest, EnvironmentSettingsResponse, EnvironmentSettingsSnapshot, SetupSettingsOptions } from "./settings-contracts.ts";

const PROJECT_ROOT = resolveApplicationContext().hostRoot;
export { getSetupExecutionEnvironment } from "../environment.ts";

/** @aiPurpose Provide a data-only local settings handler. @aiUsage The host owns authentication, origin checks, no-store, job exclusion and plan invalidation after a successful settings save. Reveal returns only the requested local secret; inherited secrets cannot be revealed. */
export function createEnvironmentSettings({ projectRoot = PROJECT_ROOT, environment = process.env }: SetupSettingsOptions = {}) {
  function handle({ method, path, body }: EnvironmentSettingsRequest): EnvironmentSettingsResponse | undefined {
    if (path !== "/api/settings" && path !== "/api/settings/reveal") {
      return undefined;
    }
    try {
      if (method === "GET" && path === "/api/settings") {
        return { status: 200, data: snapshot({ projectRoot, environment }) };
      }
      if (method !== "POST") {
        return { status: 405, data: { error: "settings-method-not-allowed" } };
      }
      const local = readSetupLocalEnvironment(projectRoot);
      const wrangler = readWranglerVariables(projectRoot);
      const definitions = supportedDefinitions({ local, environment, wrangler });
      if (path === "/api/settings/reveal") {
        return revealSetting({ body, definitions, local });
      }
      const entries = settingUpdates({ body, definitions });
      if (!Array.isArray(entries)) {
        return entries;
      }
      upsertEnvVars({ filePath: join(projectRoot, ".env"), entries });
      return { status: 200, data: snapshot({ projectRoot, environment }) };
    } catch {
      // File/parser failures may contain private input; return only a stable recovery code.
      return { status: 500, data: { error: "settings-file-unavailable" } };
    }
  }
  return { handle };
}

function revealSetting({ body, definitions, local }: { body: unknown; definitions: readonly ConfigVariableDefinition[]; local: Record<string, string> }): EnvironmentSettingsResponse {
  const input = setupSettingsRevealSchema.safeParse(body);
  const definition = input.success ? definitions.find((item) => item.name === input.data.name) : undefined;
  if (!input.success || !definition?.sensitive || !local[definition.name]) {
    return { status: 400, data: { error: "settings-reveal-unavailable" } };
  }
  return { status: 200, data: { name: definition.name, value: local[definition.name] } };
}

function settingUpdates({ body, definitions }: { body: unknown; definitions: readonly ConfigVariableDefinition[] }): [string, string][] | EnvironmentSettingsResponse {
  const input = setupSettingsUpdateSchema.safeParse(body);
  if (!input.success || new Set(input.data.updates.map((update) => update.name)).size !== input.data.updates.length) {
    return { status: 400, data: { error: "settings-invalid-input" } };
  }
  const entries: [string, string][] = [];
  for (const update of input.data.updates) {
    const definition = definitions.find((item) => item.name === update.name);
    if (!definition?.destinations.includes("local")) {
      return { status: 400, data: { error: "settings-unsupported-key" } };
    }
    const value = update.operation === "clear" ? "" : update.value;
    if (!isSetupProxyValue({ name: update.name, value })) {
      return { status: 400, data: { error: "settings-invalid-proxy" } };
    }
    entries.push([update.name, value]);
  }
  return entries;
}

function snapshot({ projectRoot, environment }: Required<SetupSettingsOptions>): EnvironmentSettingsSnapshot {
  const local = readSetupLocalEnvironment(projectRoot);
  const wrangler = readWranglerVariables(projectRoot);
  const definitions = supportedDefinitions({ local, environment, wrangler });
  const settings = definitions.map((definition) => settingSnapshot({ definition, local, environment, wrangler }));
  const values = { ...wrangler, ...local, ...environment };
  return {
    file: ".env", settings,
    scope: {
      origin: configuredOrigin(values.NEXT_PUBLIC_SITE_URL), repository: values.SETUP_REPO || values.GITHUB_REPOSITORY || undefined,
      accountId: values.CLOUDFLARE_ACCOUNT_ID || undefined, zoneId: values.CLOUDFLARE_ZONE_ID || undefined,
    },
  };
}

function settingSnapshot({ definition, local, environment, wrangler }: { definition: ConfigVariableDefinition; local: Record<string, string>; environment: ConfigEnvironment; wrangler: Record<string, string> }): EnvironmentSetting {
  const name = definition.name;
  const proxy = SETUP_PROXY_NAMES.includes(name.toUpperCase());
  const inherited = proxy ? environment[name.toLowerCase()] ?? environment[name.toUpperCase()] : environment[name];
  const privateValue = proxy ? local[name.toLowerCase()] ?? local[name.toUpperCase()] : local[name];
  const source = settingSource({ inherited, privateValue, wrangler: wrangler[name], defaultValue: definition.defaultValue });
  const value = inherited ?? privateValue ?? wrangler[name] ?? definition.defaultValue;
  return {
    name, group: definition.group, sensitive: definition.sensitive,
    editable: definition.destinations.includes("local"), present: Boolean(value), localPresent: Boolean(local[name]), source,
    ...(!definition.sensitive ? { value, localValue: local[name] } : {}),
    destinations: definition.destinations, activation: definition.activation, setupSync: definition.setupSync, validation: definition.validation,
  };
}

function settingSource({ inherited, privateValue, wrangler, defaultValue }: { inherited: string | undefined; privateValue: string | undefined; wrangler: string | undefined; defaultValue: string | undefined }): EnvironmentSetting["source"] {
  return inherited !== undefined ? "process" : privateValue !== undefined ? "local" : wrangler !== undefined ? "wrangler" : defaultValue !== undefined ? "default" : "unset";
}

function supportedDefinitions({ local, environment, wrangler }: { local: Record<string, string>; environment: ConfigEnvironment; wrangler: Record<string, string> }): readonly ConfigVariableDefinition[] {
  return getConfigDefinitions({ priceKeys: [...getSetupPriceKeys(), ...Object.keys(local), ...Object.keys(environment), ...Object.keys(wrangler)] });
}

function readWranglerVariables(projectRoot: string): Record<string, string> {
  let content: string;
  try {
    content = readFileSync(join(projectRoot, "wrangler.jsonc"), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    throw error;
  }
  const errors: ParseError[] = [];
  const result = parse(content, errors, { allowTrailingComma: true }) as { vars?: Record<string, unknown> } | null;
  if (errors.length > 0) {
    throw new Error("Configuration is unavailable.");
  }
  return Object.fromEntries(Object.entries(result?.vars ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

function configuredOrigin(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.origin : undefined;
  } catch {
    return undefined;
  }
}
