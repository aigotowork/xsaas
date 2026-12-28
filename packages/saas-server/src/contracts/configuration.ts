/** Pure configuration DTOs and declared runtime-feature contracts; no application or I/O imports. */
export type ConfigEnvironment = Readonly<Record<string, string | undefined>>;

export interface ConfigIssue {
  key: string;
  reason: "missing" | "invalid";
  message: string;
}

export interface FeatureConfiguration {
  configured: boolean;
  enabled: boolean;
  missingKeys: readonly string[];
}

export interface PublicConfig {
  authProviders: readonly AuthProvider[];
  isGoogleSSOEnabled: boolean;
  isTurnstileEnabled: boolean;
  turnstileSiteKey: string | null;
  isBillingEnabled: boolean;
  isBillingCheckoutEnabled: boolean;
  stripePublishableKey: string | null;
  analytics: PublicAnalyticsConfig;
}

export interface AuthProvider {
  id: string;
  name: string;
  type: "social" | "oidc";
}

type AnalyticsConfigurationState = "off" | "incomplete" | "configured-to-attempt";

export interface AnalyticsConfigurationSummary {
  /** Deployment request; each transport still requires its own readiness and user consent. */
  enabled: boolean;
  browserEnabled: boolean;
  serverEnabled: boolean;
  state: AnalyticsConfigurationState;
  missingKeys: readonly string[];
}

export interface PublicAnalyticsConfig {
  /** Browser readiness, independent of the Worker-only MP credential. */
  enabled: boolean;
  state: AnalyticsConfigurationState;
  measurementId: string | null;
}

export interface ServerConfig {
  auth: {
    secret?: string;
    oidc?: {
      providerId: string;
      name: string;
      discoveryUrl: string;
      clientId: string;
      clientSecret: string;
      scopes: string[];
    };
  };
  analytics: AnalyticsConfigurationSummary & { measurementId?: string; apiSecret?: string };
  site: { url?: string };
  testMode: boolean;
  google: { clientId?: string; clientSecret?: string };
  turnstile: { siteKey?: string; secretKey?: string };
  billing: {
    secretKey?: string;
    publishableKey?: string;
    webhookSecret?: string;
    accountId?: string;
    expectedMode?: "test" | "live";
    mode: "test" | "live";
    portalConfigId?: string;
    prices: Readonly<Record<string, string>>;
    hasConfiguration: boolean;
    scopeValid: boolean;
  };
  cloudflare: { accountId?: string; zoneId?: string; apiToken?: string };
  github: { token?: string; clientId?: string; clientSecret?: string };
  resources: { googleCloudProjectId?: string; analyticsPropertyId?: string; searchConsoleProperty?: string; githubRepository?: string };
  cms: { enabled: boolean; iconifyApiOrigin?: string };
  seo: { indexingEnabled: boolean };
  email: { from?: string; fromName?: string; replyTo?: string };
  switches: { googleLogin: boolean; githubLogin: boolean; oidcLogin: boolean; turnstile: boolean; billingCheckout: boolean; promotionAdmissions: boolean; apiKeys: boolean };
  features: {
    googleLogin: FeatureConfiguration;
    githubLogin: FeatureConfiguration;
    oidcLogin: FeatureConfiguration;
    turnstile: FeatureConfiguration;
    billing: FeatureConfiguration;
    apiKeys: FeatureConfiguration;
  };
  issues: readonly ConfigIssue[];
}

export interface ConfigVariableDefinition {
  name: string;
  group: string;
  description: string;
  source: string;
  requirement: string;
  sensitive: boolean;
  destinations: readonly ("local" | "worker-var" | "worker-secret" | "github-variable" | "github-secret")[];
  activation: "local" | "deploy" | "build";
  notes: readonly string[];
  example?: string;
  commented?: boolean;
  validation?: "text" | "boolean" | "email" | "origin" | "stripe-mode" | "ga-measurement-id" | "ga-property-id" | "auth-secret" | "oidc-issuer" | "oidc-provider-id" | "provider-name";
  requiredFor?: keyof ServerConfig["features"];
  defaultValue?: string;
  setupSync: boolean;
}

export interface ConfigVariableDiagnostic {
  definition: ConfigVariableDefinition;
  status: "configured" | "missing" | "invalid" | "unset";
  issues: readonly ConfigIssue[];
}

export interface ConfigDiagnostics {
  features: ServerConfig["features"];
  variables: readonly ConfigVariableDiagnostic[];
}

/** @aiPurpose Native contracts for declared runtime features and their durable operational overrides. */

export const FEATURE_KEYS = ["googleLogin", "githubLogin", "oidcLogin", "turnstile", "billingCheckout", "apiKeys"] as const;

export const FEATURE_OVERRIDE_REASON_MAX_LENGTH = 1000;
export const FEATURE_OVERRIDE_ACTOR_MAX_LENGTH = 255;
export const FEATURE_OVERRIDE_HISTORY_LIMIT = 30;

export const FEATURE_OVERRIDE_ERRORS = {
  invalid: "feature_override_invalid",
  conflict: "feature_override_conflict",
  unavailable: "feature_override_unavailable",
} as const;

export type FeatureKey = typeof FEATURE_KEYS[number];

export interface FeatureOverride {
  key: FeatureKey;
  overrideValue: boolean | null;
  revision: number;
  updatedAt: string;
  updatedByUserId: string;
}

export interface RuntimeFeatureState {
  key: FeatureKey;
  defaultValue: boolean;
  overrideValue: boolean | null;
  requested: boolean;
  configured: boolean;
  enabled: boolean;
  revision: number;
  updatedAt: string | null;
  updatedByUserId: string | null;
}

export type RuntimeFeatures = Record<FeatureKey, RuntimeFeatureState>;

export interface UpdateFeatureOverrideInput {
  key: FeatureKey;
  value: boolean | null;
  expectedRevision: number;
  reason: string;
  actorId: string;
}

export interface FeatureOverrideChange {
  key: FeatureKey;
  revision: number;
  previousValue: boolean | null;
  value: boolean | null;
  reason: string;
  actorId: string;
  changedAt: string;
}
