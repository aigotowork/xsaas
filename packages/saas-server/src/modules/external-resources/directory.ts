/** @aiPurpose Own static service classification and project configuration relationships. */
import type { ExternalResource, ResourceKind } from "./contracts";

const SERVICES = {
  worker: { provider: "cloudflare", category: "infrastructure", areas: ["config", "deployment", "scheduler"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID"] },
  dns: { provider: "cloudflare", category: "infrastructure", areas: ["config", "deployment", "seo", "mail"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_ZONE_ID", "NEXT_PUBLIC_SITE_URL"] },
  d1: { provider: "cloudflare", category: "infrastructure", areas: ["config", "database"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID"] },
  kv: { provider: "cloudflare", category: "infrastructure", areas: ["config", "database", "storage", "auth"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID"] },
  r2: { provider: "cloudflare", category: "infrastructure", areas: ["config", "storage", "mail"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_S3_ACCESS_KEY", "CLOUDFLARE_S3_SECRET_KEY", "CLOUDFLARE_S3_ENDPOINT"] },
  queue: { provider: "cloudflare", category: "infrastructure", areas: ["config", "scheduler"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_QUEUE_IDS"] },
  images: { provider: "cloudflare", category: "infrastructure", areas: ["config", "storage"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID"] },
  emailSending: { provider: "cloudflare", category: "infrastructure", areas: ["config", "mail"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID", "EMAIL_FROM", "EMAIL_FROM_NAME", "EMAIL_REPLY_TO"] },
  emailRouting: { provider: "cloudflare", category: "infrastructure", areas: ["config", "mail"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_ZONE_ID", "EMAIL_REPLY_TO"] },
  turnstile: { provider: "cloudflare", category: "identity", areas: ["config", "auth"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID", "NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "FEATURE_TURNSTILE_ENABLED", "APP_TEST_MODE"] },
  stripe: { provider: "stripe", category: "billing", areas: ["config", "billing"], configurationKeys: ["STRIPE_ACCOUNT_ID", "STRIPE_MODE", "STRIPE_SECRET_KEY", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PORTAL_CONFIG_ID", "FEATURE_BILLING_CHECKOUT_ENABLED"] },
  analytics: { provider: "google", category: "analytics", areas: ["config", "seo"], configurationKeys: ["GOOGLE_ANALYTICS_PROPERTY_ID"] },
  searchConsole: { provider: "google", category: "analytics", areas: ["config", "seo"], configurationKeys: ["GOOGLE_SEARCH_CONSOLE_PROPERTY"] },
  googleOAuth: { provider: "google", category: "identity", areas: ["config", "auth"], configurationKeys: ["GOOGLE_CLOUD_PROJECT_ID", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "FEATURE_GOOGLE_LOGIN_ENABLED"] },
  github: { provider: "github", category: "deployment", areas: ["config", "deployment"], configurationKeys: ["GITHUB_REPOSITORY"] },
} as const satisfies Record<ResourceKind, Pick<ExternalResource, "provider" | "category" | "areas" | "configurationKeys">>;

/** @aiPurpose Apply the single service directory to a resolved instance. @aiUsage Internal rules provide only safe identity, bindings and actions. */
export function defineResource({ kind, id = kind, target, actions, bindings = [], configurationKeys = [] }: {
  kind: ResourceKind;
  id?: string;
  target: ExternalResource["target"];
  actions: ExternalResource["actions"];
  bindings?: readonly string[];
  configurationKeys?: readonly string[];
}): ExternalResource {
  const service = SERVICES[kind];
  return {
    id,
    kind,
    provider: service.provider,
    category: service.category,
    areas: [...service.areas],
    configurationKeys: [...new Set([...service.configurationKeys, ...configurationKeys])],
    bindings: [...new Set(bindings)].sort(),
    target,
    actions,
  };
}

/** @aiPurpose Validate a complete external identifier without silently changing its meaning. @aiUsage Internal rules supply a platform-specific pattern; whitespace is rejected, including final newlines. */
export function parseIdentifier({ value, pattern }: { value?: string; pattern: RegExp }): string | null {
  return value && value === value.trim() && pattern.test(value) ? value : null;
}
