import "server-only";
import { env } from "cloudflare:workers";
import type { ConfigEnvironment } from "./contracts.ts";
import { getConfigDefinitions } from "./definitions.ts";
import { CMS_ENABLED } from "./cms.ts";
import { SEO_INDEXING_ENABLED } from "./seo.ts";

/** Bind deployment scalars at this application's configuration boundary; the shared engine owns validation. */
export function readConfigEnvironment(): ConfigEnvironment {
  const bindings: Record<string, unknown> = { ...env };
  const environment: Record<string, string | undefined> = {};
  for (const { name } of getConfigDefinitions()) {
    const value = bindings[name];
    environment[name] = typeof value === "string" ? value : process.env[name];
  }
  return {
    ...environment,
    NEXT_PUBLIC_SITE_URL: typeof bindings.NEXT_PUBLIC_SITE_URL === "string" ? bindings.NEXT_PUBLIC_SITE_URL : process.env.NEXT_PUBLIC_SITE_URL,
    GOOGLE_CLIENT_ID: undefined,
    GOOGLE_CLIENT_SECRET: undefined,
    GITHUB_CLIENT_ID: undefined,
    GITHUB_CLIENT_SECRET: undefined,
    OIDC_CLIENT_ID: undefined,
    OIDC_CLIENT_SECRET: undefined,
    FEATURE_GOOGLE_LOGIN_ENABLED: "false",
    FEATURE_GITHUB_LOGIN_ENABLED: "false",
    FEATURE_OIDC_LOGIN_ENABLED: "false",
    FEATURE_TURNSTILE_ENABLED: "false",
    FEATURE_BILLING_CHECKOUT_ENABLED: "false",
    FEATURE_API_KEYS_ENABLED: "false",
    FEATURE_PROMOTION_ADMISSIONS_ENABLED: "false",
    FEATURE_CMS_ENABLED: String(CMS_ENABLED),
    FEATURE_SEO_INDEXING_ENABLED: String(SEO_INDEXING_ENABLED),
  };
}
