import "server-only";

import { API_CATALOG_PATH, API_OPENAPI_SPEC_PATH, SITE_NAME, SITE_URL } from "@xsaas/app/config/constants.ts";
import { getMcpEndpointUrl } from "@xsaas/app/config/constants/agent-clients.ts";
import { contentContract } from "@xsaas/saas-server/contracts/public/content.ts";
import { feedbackContract } from "@xsaas/saas-server/contracts/public/feedback.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { buildAbsoluteMarkdownPageUrl, singleLine } from "@xsaas/saas-server/modules/content/representations/index.ts";
import { RATE_LIMITS } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { candidateRefKey, pageKeyKey } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import { resolveDirectorySeo } from "@xsaas/saas-server/modules/seo/policy/index.ts";
import type { SeoPageService } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";

export async function buildContentLlmsTxt({ pages }: { pages: Pick<SeoPageService, "readPublicDirectoryBasis"> }): Promise<string> {
  const docsSearchPath = contentContract.searchPublicDocs["~orpc"].route.path;
  const feedbackPath = feedbackContract.submitPublicFeedback["~orpc"].route.path;
  const { directory, context, llmsExcludedCandidates } = await pages.readPublicDirectoryBasis();
  if (directory.completeness !== "complete") {
    throw new Error("Content directory unavailable");
  }
  const resolutions = resolveDirectorySeo({ pages: directory.pages, context });
  const lines = [`# ${SITE_NAME}`, ""];
  const seen = new Set<string>();
  const excluded = new Set(llmsExcludedCandidates.map(candidateRefKey));
  for (const [index, page] of directory.pages.entries()) {
    if (page.publication.state !== "published" || page.access !== "public" || page.route.state !== "served" || page.route.rendition !== "real" || page.route.key.locale !== DEFAULT_LOCALE) {
      continue;
    }
    const key = pageKeyKey(page.route.key);
    if (excluded.has(candidateRefKey(page.candidate)) || seen.has(key) || resolutions[index]?.indexReasons.some((reason) => ["policy.noindex", "collection.noindex", "canonical.other", "content.empty"].includes(reason.code))) {
      continue;
    }
    seen.add(key);
    const pathname = localizedPathname({ pathname: page.route.key.pathname, locale: page.route.key.locale });
    const url = page.markdown ? buildAbsoluteMarkdownPageUrl({ pathname }) : `${SITE_URL}${pathname}`;
    lines.push(`- [${escapeLink(page.title)}](${url})${page.description ? `: ${singleLine(page.description)}` : ""}`);
  }
  lines.push("", "## Search", "", `- [Documentation search API](${SITE_URL}${docsSearchPath}?q=authentication&limit=8): Find public documentation. The \`q\` parameter is required. \`limit\` defaults to 8 and accepts 1-20. Optional \`locale\` selects the served content language and defaults to \`${DEFAULT_LOCALE}\`. The JSON response returns matching page metadata and excerpts.`,
    "", "Documentation search is declared in the public OpenAPI contract and is available through the generated SDK, CLI and selected MCP tools. Errors use stable problem+json codes.",
    "", "## Feedback", "",
    `- [Submit feedback](${SITE_URL}${feedbackPath}): POST bounded JSON with a UUID v4 Idempotency-Key header. Anonymous requests are supported; cookie-bearing requests require the same Origin. This operation is available in the generated SDK and CLI and is hidden from MCP.`,
    "", "## Account recovery and verification", "",
    `- [Request a password reset](${SITE_URL}/api/v1/auth/forgot-password): POST JSON with \`email\` and a \`captchaToken\` when Turnstile is enabled. No login session or API key is required. Unknown and suspended accounts return the same success response without sending an email. \`Accept-Language\` selects the reset email locale.`,
    `- [Password reset API](${SITE_URL}/api/v1/auth/reset-password): POST JSON with \`token\` from the reset email and the new \`password\`. No login session or API key is required; the reset token authorizes the operation. Success returns \`{ "success": true }\`; failures use problem+json. Its oRPC contract is included in OpenAPI and generated SDK/CLI consumers, but it is not exposed as an MCP tool.`,
    `- [Verify an email address](${SITE_URL}/api/v1/auth/verify-email): POST JSON with \`token\` from the verification email. No login session or API key is required; the token authorizes verification and is consumed after success. These account recovery and verification operations appear in OpenAPI and generated SDK/CLI consumers, but are hidden from MCP.`,
    "", "## API and MCP", "",
    `- [API catalog](${SITE_URL}${API_CATALOG_PATH}): RFC 9727 linkset with the REST API, the MCP endpoint, and where each one is described.`,
    `- [OpenAPI document](${SITE_URL}${API_OPENAPI_SPEC_PATH}): Generated OpenAPI 3.1 contract shared by REST, MCP tools, SDK calls and CLI commands, with operations, scopes, schemas, and errors.`,
    `- [MCP endpoint](${getMcpEndpointUrl()}): Streamable HTTP endpoint for the same operations as agent tools. Use an API key or OAuth.`, "",
    "Team operations address resource and billing workspaces. Team summaries identify `kind` as `personal` or `shared`. Each verified account has its own personal workspace; membership in a paid shared team never upgrades that separate workspace. Personal workspaces cannot accept invitations or additional members. Product configuration may disable creating and joining shared teams while preserving existing shared access and billing. A team-scoped credential is confined to its workspace, including when that workspace is personal; an account-wide credential remains limited by the owner's live membership permissions.",
    "",
    "API Key scopes are explicit resource read/write grants; write does not imply read or another resource. Account and single-workspace audiences remain fixed after creation. Only createApiKey returns the one-time secret. Key authentication reads current database state; revocation and scope changes apply to authentication started after commit, while in-flight requests may finish. Disabled API Key authentication returns 401; authenticated creation/scope updates return PRECONDITION_FAILED (409). Authorized OAuth callers can still list/revoke existing keys while disabled. Unavailable feature or authoritative key state fails closed with 503. A child key cannot outlive an expiring parent key.",
    "",
    "Workspace billing operations expose effective entitlements, balances, usage operations, event timelines, purchases and grant processing states with `billing:read`. Checkout requires `billing:write` and the caller's live billing permission. Products use exact immutable id/revision references. Reuse the same request key and parameters to recover a checkout after a lost response; a checkout return never proves payment. Usage reservation and settlement are trusted server operations and cannot be submitted through public credentials.",
    "",
    "Personal promotion operations expose referral codes, masked referrals, fixed newcomer enrollments, check-in eligibility and reward history with account-wide `promotion:read`. `promotion:write` permits personal check-in claims and entitlement-code redemption; it cannot select another beneficiary or issue arbitrary rewards. Preserve the original redemption request key after a lost response. Promotion assets and history remain readable when Stripe collection is disabled. Purchase history distinguishes expected checkout discounts from verified per-payment amounts and missing records. Campaign and Stripe resource administration is available only through the separate internal admin surface.",
    "",
    `Authenticated REST requests and MCP calls share a limit of ${RATE_LIMITS.API_AUTHED.limit} requests per ${RATE_LIMITS.API_AUTHED.windowInSeconds} seconds per credential. Responses include \`RateLimit-Limit\`, \`RateLimit-Remaining\`, and \`RateLimit-Reset\`. A 429 response also includes \`retry-after\`.`,
    "");
  return lines.join("\n");
}

function escapeLink(value: string): string {
  return singleLine(value).replace(/\\/g, "\\\\").replace(/\[/g, "\\[").replace(/\]/g, "\\]");
}
