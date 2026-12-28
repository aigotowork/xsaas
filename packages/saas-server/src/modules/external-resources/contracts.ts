/** @aiPurpose Describe resource identities and safe administration links; credentials are never inputs. */
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/index.ts";

export type ResourceProvider = "cloudflare" | "stripe" | "google" | "github";
export type ResourceCategory = "infrastructure" | "billing" | "analytics" | "identity" | "deployment";
export type ResourceArea = "config" | "billing" | "seo" | "mail" | "database" | "storage" | "scheduler" | "auth" | "deployment";
export type ResourceKind = "worker" | "dns" | "d1" | "kv" | "r2" | "queue" | "images" | "emailSending" | "emailRouting" | "turnstile" | "stripe" | "analytics" | "searchConsole" | "googleOAuth" | "github";
type ResourceActionId = "overview" | "logs" | "settings" | "prices" | "webhooks" | "reports" | "performance" | "credentials" | "actions";

export interface ResourceAction {
  id: ResourceActionId;
  href: string;
  scope: "resource" | "service";
  missingKeys: readonly string[];
}

export interface ExternalResource {
  id: string;
  kind: ResourceKind;
  provider: ResourceProvider;
  category: ResourceCategory;
  areas: readonly ResourceArea[];
  configurationKeys: readonly string[];
  bindings: readonly string[];
  target: { name: string | null; accountId: string | null; mode: "test" | "live" | null };
  stripeIdentity?: {
    source: "credentials" | "configuration";
    configuredAccountId: string | null;
    expectedMode: "test" | "live" | null;
    conflict: boolean;
  };
  actions: readonly ResourceAction[];
}

export interface CloudflareResourceMetadata {
  workerName?: string;
  zoneName?: string;
  databases: readonly { id?: string; name?: string; bindings: readonly string[] }[];
  namespaces: readonly { id?: string; bindings: readonly string[] }[];
  buckets: readonly { name?: string; jurisdiction?: string; bindings: readonly string[] }[];
  queues: readonly { id?: string; accountId?: string; name?: string; bindings: readonly string[] }[];
  images: boolean;
  email: boolean;
}

export interface CloudflareQueueIdentity {
  accountId: string;
  name: string;
  id: string;
}

export interface ExternalResourceInput {
  cloudflare: {
    accountId?: string;
    zoneId?: string;
    turnstileSiteKey?: string;
    metadata: CloudflareResourceMetadata;
  };
  stripe: { accountId?: string; credentialAccountId?: string; expectedMode?: "test" | "live"; mode: "test" | "live"; priceKeys: readonly string[] };
  google: { projectId?: string; analyticsPropertyId?: string; searchConsoleProperty?: string };
  github: { repository?: string };
}

export interface ResolveExternalResourcesInput {
  input: ExternalResourceInput;
}

export interface SelectExternalResourcesInput {
  resources: readonly ExternalResource[];
  area: ResourceArea;
}

export type StripeObjectKind = "product" | "price" | "customer" | "subscription" | "invoice" | "paymentIntent" | "checkoutSession";

export interface StripeObjectLinkInput {
  scope: ProviderScope;
  kind: StripeObjectKind;
  id: string;
}
