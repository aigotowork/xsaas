import type { OpenAPIV3_1 } from "openapi-types";

import { API_VERSION, OAUTH_AUTHORIZE_PATH, OAUTH_TOKEN_PATH, SITE_NAME, SITE_URL } from "@xsaas/app/config/constants.ts";
import { API_SECURITY_SCHEME_BEARER, API_SECURITY_SCHEME_OAUTH2, API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { API_SCOPES } from "@xsaas/saas-server/runtime/operation/scopes.ts";

// Selected-application document metadata consumes pure operation tags and security references.
// Contracts and browser clients import contracts/openapi-metadata.ts directly.

function scopeCatalog(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(API_SCOPES).map(([scope, definition]) => [scope, definition.description]),
  );
}

export function buildApiInfo(): OpenAPIV3_1.InfoObject {
  return {
    title: `${SITE_NAME} API`,
    version: API_VERSION,
    description:
      `Public REST API for ${SITE_NAME}. Each operation declares whether it requires a bearer API key or an OAuth 2.1 access token. ` +
      "Password-reset requests require a Turnstile challenge when enabled; password changes and email verification require a valid email token. These authentication operations require no bearer credential. " +
      "Scopes narrow what a credential may do; team permissions are still enforced per request. " +
      "Errors are RFC 9457 problem documents whose `code` member is a stable, untranslated identifier. " +
      "Rate-limited operations return `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset` " +
      "(seconds until the window resets) for the bucket the request was charged against.",
  };
}

// Origin only: each contract path already carries its complete API prefix.
export function buildApiServers(): OpenAPIV3_1.ServerObject[] {
  return [{ url: SITE_URL, description: SITE_NAME }];
}

export function buildApiSecuritySchemes(): Record<string, OpenAPIV3_1.SecuritySchemeObject> {
  return {
    [API_SECURITY_SCHEME_BEARER]: {
      type: "http",
      scheme: "bearer",
      description: "An API key created from account or team settings, sent as `Authorization: Bearer <key>`.",
    },
    [API_SECURITY_SCHEME_OAUTH2]: {
      type: "oauth2",
      description: "OAuth 2.1 authorization code flow with PKCE, for third-party apps and agent clients.",
      flows: {
        authorizationCode: {
          authorizationUrl: `${SITE_URL}${OAUTH_AUTHORIZE_PATH}`,
          tokenUrl: `${SITE_URL}${OAUTH_TOKEN_PATH}`,
          scopes: scopeCatalog(),
        },
      },
    },
  };
}

export function buildApiTags(): OpenAPIV3_1.TagObject[] {
  return Object.values(API_TAGS).map((name) => ({ name }));
}
