/** @aiPurpose Resolve allowlisted deployment scalars into private configuration and safe diagnostics. */
import { EMAIL_PATTERN, z } from "@xsaas/saas-server/contracts/validation.ts";

import type { ConfigDiagnostics, ConfigEnvironment, ConfigIssue, ConfigVariableDefinition, FeatureConfiguration, ServerConfig } from "@xsaas/saas-server/contracts/configuration.ts";
import { getConfigDefinitions } from "./definitions.ts";
import { parseSiteUrl } from "./site-origin.ts";
import { isAnalyticsMeasurementId, isAnalyticsPropertyId } from "./analytics.ts";

const CONFIG_VALUE_MAX_LENGTH = 4096;
const TEXT_VALUE = z.string().max(CONFIG_VALUE_MAX_LENGTH);
const EMAIL_VALUE = TEXT_VALUE.email({ pattern: EMAIL_PATTERN });
const BOOLEAN_VALUE = z.enum(["true", "false"]);
const STRIPE_MODE_VALUE = z.enum(["test", "live"]);
const GA_MEASUREMENT_ID_VALUE = z.custom<string>(isAnalyticsMeasurementId);
const GA_PROPERTY_ID_VALUE = z.custom<string>(isAnalyticsPropertyId);
const AUTH_SECRET_VALUE = TEXT_VALUE.min(32);
const OIDC_PROVIDER_ID_VALUE = z.string().max(64).regex(/^[a-z][a-z0-9-]*$/).refine((value) => !["google", "github", "credential"].includes(value));
const PROVIDER_NAME_VALUE = z.string().max(100).regex(/^[^\p{Cc}]+$/u);
const ANALYTICS_REQUIRED_KEYS = ["GOOGLE_ANALYTICS_MEASUREMENT_ID", "GOOGLE_ANALYTICS_API_SECRET"] as const;
const VALUE_SCHEMAS = { text: TEXT_VALUE, email: EMAIL_VALUE, boolean: BOOLEAN_VALUE, "stripe-mode": STRIPE_MODE_VALUE, "ga-measurement-id": GA_MEASUREMENT_ID_VALUE, "ga-property-id": GA_PROPERTY_ID_VALUE, "auth-secret": AUTH_SECRET_VALUE, "oidc-provider-id": OIDC_PROVIDER_ID_VALUE, "provider-name": PROVIDER_NAME_VALUE };
const FEATURE_SWITCHES = {
  googleLogin: "FEATURE_GOOGLE_LOGIN_ENABLED",
  githubLogin: "FEATURE_GITHUB_LOGIN_ENABLED",
  oidcLogin: "FEATURE_OIDC_LOGIN_ENABLED",
  turnstile: "FEATURE_TURNSTILE_ENABLED",
  billing: "FEATURE_BILLING_CHECKOUT_ENABLED",
  apiKeys: "FEATURE_API_KEYS_ENABLED",
} as const;

/** @aiPurpose Resolve validated deployment configuration. @aiUsage Supply explicit scalar inputs; secrets remain on the private result. */
export function resolveConfig({ environment }: { environment: ConfigEnvironment }): ServerConfig {
  return resolve({ environment }).config;
}

/** @aiPurpose Project value-free configuration diagnostics. @aiUsage Supply the same scalar inputs used by server configuration resolution. */
export function resolveConfigDiagnostics({ environment }: { environment: ConfigEnvironment }): ConfigDiagnostics {
  const { config, definitions, values } = resolve({ environment });
  return {
    features: config.features,
    variables: definitions.map((definition) => {
      const issues = config.issues.filter((issue) => issue.key === definition.name);
      const invalid = issues.some((issue) => issue.reason === "invalid");
      const missing = issues.some((issue) => issue.reason === "missing");
      return {
        definition,
        status: invalid ? "invalid" : missing ? "missing" : values[definition.name] === undefined ? "unset" : "configured",
        issues,
      };
    }),
  };
}

function resolve({ environment }: { environment: ConfigEnvironment }) {
  const definitions = getConfigDefinitions({ priceKeys: Object.keys(environment) });
  const issues: ConfigIssue[] = [];
  const values = parseConfigValues({ definitions, environment, issues });

  const switches = {
    googleLogin: resolveSwitch({ name: FEATURE_SWITCHES.googleLogin, definitions, values, issues }),
    githubLogin: resolveSwitch({ name: FEATURE_SWITCHES.githubLogin, definitions, values, issues }),
    oidcLogin: resolveSwitch({ name: FEATURE_SWITCHES.oidcLogin, definitions, values, issues }),
    turnstile: resolveSwitch({ name: FEATURE_SWITCHES.turnstile, definitions, values, issues }),
    billingCheckout: resolveSwitch({ name: FEATURE_SWITCHES.billing, definitions, values, issues }),
    promotionAdmissions: resolveSwitch({ name: "FEATURE_PROMOTION_ADMISSIONS_ENABLED", definitions, values, issues }),
    apiKeys: resolveSwitch({ name: FEATURE_SWITCHES.apiKeys, definitions, values, issues }),
  };
  const testMode = values.APP_TEST_MODE === "true";
  const features = {
    googleLogin: resolveFeature({ feature: "googleLogin", enabled: switches.googleLogin, definitions, environment, values, issues }),
    githubLogin: resolveFeature({ feature: "githubLogin", enabled: switches.githubLogin, definitions, environment, values, issues }),
    oidcLogin: resolveFeature({ feature: "oidcLogin", enabled: switches.oidcLogin, definitions, environment, values, issues }),
    turnstile: resolveFeature({ feature: "turnstile", enabled: switches.turnstile && !testMode, definitions, environment, values, issues }),
    billing: resolveFeature({ feature: "billing", enabled: switches.billingCheckout, definitions, environment, values, issues }),
    apiKeys: resolveFeature({ feature: "apiKeys", enabled: switches.apiKeys, definitions, environment, values, issues }),
  };
  const analytics = resolveAnalytics({ definitions, values, issues });
  const billing = resolveBilling({ definitions, environment, values, issues });

  const config: ServerConfig = {
    auth: {
      secret: values.AUTH_SECRET,
      oidc: resolveOidc({ values }),
    },
    analytics,
    site: { url: values.NEXT_PUBLIC_SITE_URL },
    testMode,
    google: { clientId: values.GOOGLE_CLIENT_ID, clientSecret: values.GOOGLE_CLIENT_SECRET },
    turnstile: { siteKey: values.NEXT_PUBLIC_TURNSTILE_SITE_KEY, secretKey: values.TURNSTILE_SECRET_KEY },
    billing,
    cloudflare: { accountId: values.CLOUDFLARE_ACCOUNT_ID, zoneId: values.CLOUDFLARE_ZONE_ID, apiToken: values.CLOUDFLARE_API_TOKEN },
    github: { token: values.GITHUB_TOKEN, clientId: values.GITHUB_CLIENT_ID, clientSecret: values.GITHUB_CLIENT_SECRET },
    resources: {
      googleCloudProjectId: values.GOOGLE_CLOUD_PROJECT_ID,
      analyticsPropertyId: values.GOOGLE_ANALYTICS_PROPERTY_ID,
      searchConsoleProperty: values.GOOGLE_SEARCH_CONSOLE_PROPERTY,
      githubRepository: values.GITHUB_REPOSITORY,
    },
    cms: {
      enabled: resolveSwitch({ name: "FEATURE_CMS_ENABLED", definitions, values, issues }),
      iconifyApiOrigin: values.ICONIFY_API_ORIGIN,
    },
    seo: { indexingEnabled: resolveSwitch({ name: "FEATURE_SEO_INDEXING_ENABLED", definitions, values, issues }) },
    email: { from: values.EMAIL_FROM, fromName: values.EMAIL_FROM_NAME, replyTo: values.EMAIL_REPLY_TO },
    switches,
    features,
    issues,
  };
  return { config, definitions, values };
}

function parseConfigValues({ definitions, environment, issues }: {
  definitions: readonly ConfigVariableDefinition[];
  environment: ConfigEnvironment;
  issues: ConfigIssue[];
}): ConfigEnvironment {
  const values: Record<string, string | undefined> = {};
  for (const definition of definitions) {
    const value = environment[definition.name]?.trim();
    if (!value) {
      continue;
    }
    const parsed = parseVariable({ definition, value });
    if (parsed === undefined) {
      issues.push({ key: definition.name, reason: "invalid", message: "invalid_value" });
    } else {
      values[definition.name] = parsed;
    }
  }
  return values;
}

function resolveAnalytics({ definitions, values, issues }: {
  definitions: readonly ConfigVariableDefinition[];
  values: ConfigEnvironment;
  issues: ConfigIssue[];
}): ServerConfig["analytics"] {
  const analyticsRequested = resolveSwitch({ name: "FEATURE_ANALYTICS_ENABLED", definitions, values, issues });
  const analyticsMissingKeys = ANALYTICS_REQUIRED_KEYS.filter((key) => !values[key]);
  const analyticsBrowserEnabled = analyticsRequested && Boolean(values.GOOGLE_ANALYTICS_MEASUREMENT_ID);
  const analyticsEnabled = analyticsRequested && analyticsMissingKeys.length === 0;
  if (analyticsRequested) {
    for (const key of analyticsMissingKeys) {
      if (!issues.some((issue) => issue.key === key)) {
        issues.push({ key, reason: "missing", message: "required_for_feature" });
      }
    }
  }
  return {
    enabled: analyticsRequested,
    browserEnabled: analyticsBrowserEnabled,
    serverEnabled: analyticsEnabled,
    state: !analyticsRequested ? "off" : analyticsEnabled ? "configured-to-attempt" : "incomplete",
    missingKeys: analyticsMissingKeys,
    measurementId: values.GOOGLE_ANALYTICS_MEASUREMENT_ID,
    apiSecret: values.GOOGLE_ANALYTICS_API_SECRET,
  };
}

function resolveBilling({ definitions, environment, values, issues }: {
  definitions: readonly ConfigVariableDefinition[];
  environment: ConfigEnvironment;
  values: ConfigEnvironment;
  issues: ConfigIssue[];
}): ServerConfig["billing"] {
  const mode = values.STRIPE_SECRET_KEY?.includes("_live_") ? "live" : "test";
  const parsedMode = STRIPE_MODE_VALUE.safeParse(values.STRIPE_MODE);
  const expectedMode = parsedMode.success ? parsedMode.data : undefined;
  if (expectedMode && expectedMode !== mode) {
    issues.push({ key: "STRIPE_MODE", reason: "invalid", message: "stripe_mode_mismatch" });
  }

  const prices: Record<string, string> = {};
  for (const definition of definitions) {
    const value = values[definition.name];
    if (definition.name.startsWith("STRIPE_PRICE_") && value) {
      prices[definition.name] = value;
    }
  }
  return {
    secretKey: values.STRIPE_SECRET_KEY,
    publishableKey: values.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
    webhookSecret: values.STRIPE_WEBHOOK_SECRET,
    accountId: values.STRIPE_ACCOUNT_ID,
    expectedMode,
    mode,
    portalConfigId: values.STRIPE_PORTAL_CONFIG_ID,
    prices,
    hasConfiguration: definitions.some((definition) => definition.requiredFor === "billing" && Boolean(environment[definition.name]?.trim())),
    scopeValid: !issues.some((issue) => issue.reason === "invalid" && (issue.key === "STRIPE_ACCOUNT_ID" || issue.key === "STRIPE_MODE")),
  };
}

function resolveOidc({ values }: { values: ConfigEnvironment }): ServerConfig["auth"]["oidc"] {
  const { OIDC_ISSUER_URL: issuer, OIDC_CLIENT_ID: clientId, OIDC_CLIENT_SECRET: clientSecret, OIDC_PROVIDER_ID: providerId, OIDC_PROVIDER_NAME: name } = values;
  if (!issuer || !clientId || !clientSecret || !providerId || !name) {
    return undefined;
  }
  return { providerId, name, discoveryUrl: `${issuer}/.well-known/openid-configuration`, clientId, clientSecret, scopes: ["openid", "profile", "email"] };
}

function parseVariable({ definition, value }: { definition: ConfigVariableDefinition; value: string }): string | undefined {
  const validation = definition.validation ?? "text";
  if (validation === "origin") {
    return parseSiteUrl(value);
  }
  if (validation === "oidc-issuer") {
    const url = value.length <= 2048 ? URL.parse(value) : null;
    return url?.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash
      ? url.href.replace(/\/$/, "") : undefined;
  }
  const parsed = (VALUE_SCHEMAS[validation]).safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

function resolveSwitch({ name, definitions, values, issues }: { name: string; definitions: readonly ConfigVariableDefinition[]; values: ConfigEnvironment; issues: readonly ConfigIssue[] }): boolean {
  if (issues.some((issue) => issue.key === name)) {
    return false;
  }
  return (values[name] ?? definitions.find((definition) => definition.name === name)?.defaultValue) === "true";
}

function resolveFeature({ feature, enabled, definitions, environment, values, issues }: {
  feature: keyof ServerConfig["features"];
  enabled: boolean;
  definitions: readonly ConfigVariableDefinition[];
  environment: ConfigEnvironment;
  values: ConfigEnvironment;
  issues: ConfigIssue[];
}): FeatureConfiguration {
  const required = definitions.filter((definition) => definition.requiredFor === feature);
  const missingKeys = required.filter((definition) => !environment[definition.name]?.trim()).map((definition) => definition.name);
  const configured = required.every((definition) => Boolean(values[definition.name]));
  const requested = required.some((definition) => Boolean(environment[definition.name]?.trim())) || environment[FEATURE_SWITCHES[feature]]?.trim() === "true";
  if (requested) {
    for (const key of missingKeys) {
      issues.push({ key, reason: "missing", message: "required_for_feature" });
    }
  }
  return { configured, enabled: configured && enabled, missingKeys };
}
