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
    FEATURE_CMS_ENABLED: String(CMS_ENABLED),
    FEATURE_SEO_INDEXING_ENABLED: String(SEO_INDEXING_ENABLED),
  };
}
