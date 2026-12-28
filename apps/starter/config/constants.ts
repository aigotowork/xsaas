import type { Route } from "next";
import { createApplicationConstants } from "@xsaas/saas-server/contracts/policy.ts";
import { getSiteUrl } from "./site.ts";

export * from "@xsaas/saas-server/contracts/policy.ts";
export * from "@xsaas/saas-server/modules/oauth/policy/oauth.ts";
export { I18N_ENABLED } from "./i18n/config.ts";

// Product identity is explicit; scanner prefixes and public discovery remain app-specific.
export const {
  SITE_NAME, SITE_URL, SITE_DOMAIN, GITHUB_REPO_URL,
  API_KEY_PREFIX_LIVE, API_KEY_PREFIX_TEST, API_KEY_PREFIX_ADMIN,
  LLMS_DESCRIBED_BY_RELATION, HTML_DISCOVERY_RELATIONS,
} = createApplicationConstants({
  siteName: "xsaas",
  siteUrl: getSiteUrl("https://xsaas.example.com"),
  githubRepoUrl: "https://github.com/your-org/xsaas",
  apiKeyPrefixLive: "saas_live_",
  apiKeyPrefixTest: "saas_test_",
});

// Source capability choice; disabling open DCR leaves existing grants and discovery intact.
export const OAUTH_OPEN_DCR_ENABLED = true;

export const BLOG_POSTS_PER_PAGE = 12;
export const REDIRECT_AFTER_SIGN_IN = "/dashboard" as Route;
// App routes that more than one server action revalidates. API keys render on both surfaces, so a
// team key write has to invalidate the team page as well as the settings page.
export const SETTINGS_API_MCP_PATH = "/settings/api-mcp" satisfies Route;
export const TEAMS_DASHBOARD_PATH = "/dashboard/teams" satisfies Route;
export const ADMIN_OAUTH_APPS_PATH = "/admin/oauth-apps" satisfies Route;
/** Staff-only reference for the internal admin API and MCP endpoints, and where their keys are minted. */
export const ADMIN_API_DOCS_PATH = "/admin/api" satisfies Route;
export const ADMIN_USERS_PATH = "/admin/users" satisfies Route;
export const ADMIN_TEAMS_PATH = "/admin/teams" satisfies Route;
export const ADMIN_BLOCKED_EMAILS_PATH = "/admin/blocked-emails" satisfies Route;
// Gemma 4 26B (A4B, instruction-tuned): chat-completions model used for SEO descriptions and CMS
export const DEFAULT_AI_MODEL = '@cf/google/gemma-4-26b-a4b-it' as const satisfies keyof AiModels;

