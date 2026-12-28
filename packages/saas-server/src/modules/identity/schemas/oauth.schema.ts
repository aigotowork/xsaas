import { OAUTH_QUERY_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { minMaxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

// oxlint-disable project/no-unused-module-exports -- Schemas intentionally export validation contracts and inferred types together.

// The raw authorization query string is round-tripped through the consent form and re-parsed
// server-side: the client never gets to say which scopes were approved, only which button was hit.
export const oauthConsentSchema = z.object({
  authQuery: minMaxString({ min: 1, max: OAUTH_QUERY_MAX_LENGTH }),
  decision: z.enum(["approve", "deny"]),
});

// fallow-ignore-next-line unused-type
export type OAuthConsentSchema = z.output<typeof oauthConsentSchema>;

export const revokeOAuthGrantSchema = z.object({
  grantId: idField(),
});

// fallow-ignore-next-line unused-type
export type RevokeOAuthGrantSchema = z.output<typeof revokeOAuthGrantSchema>;

export const oauthAppClientIdSchema = z.object({
  clientId: idField(),
});

// fallow-ignore-next-line unused-type
export type OAuthAppClientIdSchema = z.output<typeof oauthAppClientIdSchema>;

export const setOAuthAppVerifiedSchema = z.object({
  clientId: idField(),
  isVerified: z.boolean(),
});

// fallow-ignore-next-line unused-type
export type SetOAuthAppVerifiedSchema = z.output<typeof setOAuthAppVerifiedSchema>;

export const listOAuthAppsSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});

// fallow-ignore-next-line unused-type
export type ListOAuthAppsSchema = z.output<typeof listOAuthAppsSchema>;

export const oauthVerifyClientSchema = z.object({
  authQuery: oauthConsentSchema.shape.authQuery,
});

// oxlint-enable project/no-unused-module-exports
