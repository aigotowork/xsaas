import "server-only";

import { env } from "cloudflare:workers";

import type { ConfigEnvironment } from "./contracts.ts";
import { CMS_ENABLED } from "./cms.ts";
import { SEO_INDEXING_ENABLED } from "./seo.ts";
import { getConfigDefinitions } from "./definitions.ts";

export function readConfigEnvironment(): ConfigEnvironment {
  const workerEnvironment: Record<string, unknown> = { ...env };
  // Vinext substitutes explicit NEXT_PUBLIC reads at build time; these may not exist in runtime process.env.
  const buildEnvironment: ConfigEnvironment = {
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  };
  const definitions = getConfigDefinitions({ priceKeys: [...Object.keys(process.env), ...Object.keys(workerEnvironment)] });
  const environment: Record<string, string | undefined> = {};
  for (const { name } of definitions) {
    const workerValue = workerEnvironment[name];
    environment[name] = name === "FEATURE_CMS_ENABLED"
      ? String(CMS_ENABLED)
      : name === "FEATURE_SEO_INDEXING_ENABLED" ? String(SEO_INDEXING_ENABLED)
      : typeof workerValue === "string" ? workerValue : buildEnvironment[name] ?? process.env[name];
  }
  return environment;
}
