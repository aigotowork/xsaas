/** @aiPurpose Describe local settings without including secrets in list or save responses. */
import type { ConfigEnvironment, ConfigVariableDefinition } from "@xsaas/app/config/contracts.ts";

export { SETTING_VALUE_LIMIT } from "@xsaas/saas-server/contracts/schemas/setup-settings.schema.ts";

export interface EnvironmentSetting {
  name: string;
  group: string;
  sensitive: boolean;
  editable: boolean;
  present: boolean;
  localPresent: boolean;
  source: "process" | "local" | "wrangler" | "default" | "unset";
  value?: string;
  localValue?: string;
  destinations: ConfigVariableDefinition["destinations"];
  activation: ConfigVariableDefinition["activation"];
  setupSync: boolean;
  validation?: ConfigVariableDefinition["validation"];
}

export interface EnvironmentSettingsSnapshot {
  file: ".env";
  settings: EnvironmentSetting[];
  scope: { origin?: string; repository?: string; accountId?: string; zoneId?: string };
}

export interface EnvironmentSettingsRequest {
  method: string;
  path: string;
  body?: unknown;
}

export interface EnvironmentSettingsResponse {
  status: number;
  data: EnvironmentSettingsSnapshot | { name: string; value: string } | { error: string };
}

export interface SetupSettingsOptions {
  projectRoot?: string;
  environment?: ConfigEnvironment;
}
