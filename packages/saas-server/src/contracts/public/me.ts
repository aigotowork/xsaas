import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { meSchema, sessionIdParamSchema, sessionListSchema } from "@xsaas/saas-server/modules/api/schemas/me.schema.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { userSettingsSchema } from "@xsaas/saas-server/modules/identity/schemas/settings.schema.ts";
export const meContract = {
  getMe: publicOperation({
    serverAction: false,
    operationId: "getMe",
    tags: [API_TAGS.account],
    summary: "Get the authenticated account",
    description: "Returns the profile of the account the credential belongs to: id, email, name, role, " +
      "avatar, preferred locale, and verification/creation timestamps. " +
      "Account-level: a team-scoped API key is refused with 403.",
    scope: "profile:read",
    audience: "account",
    method: "GET",
    path: "/me",
    successStatus: 200,
    successDescription: "The authenticated account.",
    input: z.object({}),
    output: meSchema,
  }),
  updateMe: publicOperation({
    serverAction: "profile",
    operationId: "updateMe",
    tags: [API_TAGS.account],
    summary: "Update the authenticated account",
    description: "Updates the first and last name of the authenticated account. Both fields are required; " +
      "the response is the account as it stands after the update. " +
      "Account-level: a team-scoped API key is refused with 403.",
    scope: "profile:write",
    audience: "account",
    sessionAuth: "verified",
    rateLimit: "SETTINGS",
    rateLimitKey: "user",
    method: "PATCH",
    path: "/me",
    successStatus: 200,
    successDescription: "The updated account.",
    input: z.object({ body: userSettingsSchema }),
    output: meSchema,
  }),
  listMySessions: publicOperation({
    serverAction: false,
    operationId: "listMySessions",
    tags: [API_TAGS.account],
    summary: "List sign-in sessions",
    description: "Lists the account's active browser/app sign-in sessions, newest first, with the device " +
      "and location recorded at sign-in. `isCurrentSession` is false for every bearer credential. " +
      "Account-level: a team-scoped API key is refused with 403.",
    scope: "profile:read",
    audience: "account",
    sessionAuth: "required",
    rateLimit: "SETTINGS",
    rateLimitKey: "user",
    method: "GET",
    path: "/me/sessions",
    successStatus: 200,
    successDescription: "The account's sessions.",
    input: z.object({}),
    output: sessionListSchema,
  }),
  revokeMySession: publicOperation({
    serverAction: "sessions",
    operationId: "revokeMySession",
    tags: [API_TAGS.account],
    summary: "Revoke a sign-in session",
    description: "Signs the account out of one session. Revocation is scoped to the caller's own sessions, " +
      "so an unknown session id is a no-op rather than an error. " +
      "Account-level: a team-scoped API key is refused with 403.",
    scope: "profile:write",
    audience: "account",
    sessionAuth: "required",
    rateLimit: "DELETE_SESSION",
    rateLimitKey: "ip",
    method: "DELETE",
    path: "/me/sessions/{sessionId}",
    successStatus: 200,
    successDescription: "The session was revoked.",
    input: z.object({ params: sessionIdParamSchema }),
    output: successSchema,
  })
};
