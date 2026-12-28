import { describe, expect, test } from "vitest";

import * as policy from "@xsaas/saas-server/contracts/policy.ts";
import * as application from "../constants.ts";

describe("shared SaaS configuration policy", () => {
  test("the established application import reexports the canonical policy values", () => {
    const exports = new Map(Object.entries(application));
    for (const [name, value] of Object.entries(policy)) {
      expect(exports.get(name)).toBe(value);
    }
  });

  test("identity derivation has no product fallback and keeps discovery and key branding isolated", () => {
    const first = policy.createApplicationConstants({ siteName: "Alpha", siteUrl: "https://alpha.example.com", githubRepoUrl: "https://github.com/example/alpha", apiKeyPrefixLive: "alpha_live_", apiKeyPrefixTest: "alpha_test_" });
    const second = policy.createApplicationConstants({ siteName: "Beta", siteUrl: "https://beta.example.com", githubRepoUrl: "https://github.com/example/beta", apiKeyPrefixLive: "beta_live_", apiKeyPrefixTest: "beta_test_" });

    expect(first.SITE_DOMAIN).toBe("alpha.example.com");
    expect(second.SITE_DOMAIN).toBe("beta.example.com");
    expect(first.API_KEY_PREFIX_ADMIN).toBe("alpha_live_admin_");
    expect(second.API_KEY_PREFIX_ADMIN).toBe("beta_live_admin_");
    expect(first.LLMS_DESCRIBED_BY_RELATION).toEqual({ href: `https://alpha.example.com${policy.LLMS_TXT_PATH}`, rel: "describedby", type: "text/plain" });
    expect(second.HTML_DISCOVERY_RELATIONS).toEqual([
      second.LLMS_DESCRIBED_BY_RELATION,
      { href: `https://beta.example.com${policy.API_CATALOG_PATH}`, rel: "api-catalog", type: policy.API_CATALOG_CONTENT_TYPE },
    ]);
    expect(second.HTML_DISCOVERY_RELATIONS).not.toBe(first.HTML_DISCOVERY_RELATIONS);
  });

  test("a site-only consumer needs no repository or uninstalled credential identity", () => {
    const identity = { siteName: "Publication", siteUrl: "https://publication.example.test" };
    const minimal = policy.createApplicationSiteIdentity(identity);
    expect(minimal).toEqual({ SITE_NAME: identity.siteName, SITE_URL: identity.siteUrl, SITE_DOMAIN: new URL(identity.siteUrl).hostname });
    const complete = policy.createApplicationConstants({ ...identity, githubRepoUrl: "https://github.com/example/publication", apiKeyPrefixLive: "publication_live_", apiKeyPrefixTest: "publication_test_" });
    expect(complete).toMatchObject(minimal);
    expect(minimal).not.toHaveProperty("API_KEY_PREFIX_LIVE");
    expect(minimal).not.toHaveProperty("HTML_DISCOVERY_RELATIONS");
  });
});
