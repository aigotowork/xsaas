/** @aiPurpose Own pure operation tags and security references without document branding or server dependencies. */
import type { OpenAPIV3_1 } from "openapi-types";
import type { AdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";

export const API_SECURITY_SCHEME_BEARER = "apiKey";
export const API_SECURITY_SCHEME_OAUTH2 = "oauth2";
export const ADMIN_SECURITY_SCHEME_BEARER = "adminApiKey";

export const API_TAGS = {
  account: "Account",
  teams: "Teams",
  members: "Members",
  invitations: "Invitations",
  billing: "Billing",
  apiKeys: "API keys",
  content: "Content",
  feedback: "Feedback",
} as const;

export const ADMIN_API_TAGS = {
  users: "Users",
  blockedEmails: "Blocked emails",
  teams: "Teams",
  oauthApps: "OAuth apps",
  cms: "CMS",
  system: "System",
  notifications: "Notifications",
  feedback: "Feedback",
  mail: "Mail",
} as const;

/**
 * @aiPurpose Describe the public credential alternatives for an operation.
 * @aiUsage Attach to public OpenAPI operations; omitting the scope still requires a credential.
 */
export function securityForScope(scope?: ApiScope): OpenAPIV3_1.SecurityRequirementObject[] {
  const scopes = scope ? [scope] : [];

  return [
    { [API_SECURITY_SCHEME_BEARER]: scopes },
    { [API_SECURITY_SCHEME_OAUTH2]: scopes },
  ];
}

/**
 * @aiPurpose Describe the separate internal credential requirement for an admin operation.
 * @aiUsage Attach only to internal admin OpenAPI operations; do not publish internal scopes in the public document.
 */
export function securityForAdminScope(scope: AdminScope): OpenAPIV3_1.SecurityRequirementObject[] {
  return [{ [ADMIN_SECURITY_SCHEME_BEARER]: [scope] }];
}
