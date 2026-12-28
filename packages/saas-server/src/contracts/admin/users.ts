import { adminOperation } from "@xsaas/saas-server/contracts/admin-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { ADMIN_API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { adminBanEventListSchema, adminBanResultSchema, adminBanUserBodySchema, adminListUsersQuerySchema, adminSetUserRoleSchema, adminUnbanResultSchema, adminUnbanUserBodySchema, adminUserIdParamSchema, adminUserListSchema, adminUserSchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
export const adminUserContract = {
  adminListUsers: adminOperation({
    operationId: "adminListUsers",
    serverAction: false,
    tags: [ADMIN_API_TAGS.users],
    summary: "List every user on the deployment",
    description: "Lists user accounts across the whole deployment, newest first, with their role and " +
      "whether their email is verified. Optionally filters by an email substring. This is " +
      "internal staff tooling: it is not limited to the caller's own teams.",
    scope: "admin:read",
    method: "GET",
    path: "/users",
    successStatus: 200,
    successDescription: "A page of users.",
    input: z.object({ query: adminListUsersQuerySchema }),
    output: adminUserListSchema,
  }),
  adminGetUser: adminOperation({
    operationId: "adminGetUser",
    serverAction: false,
    tags: [ADMIN_API_TAGS.users],
    summary: "Get one user",
    description: "Returns one user account by id. Deliberately the same projection the listing returns: " +
      "credentials, passkeys, and sessions are not exposed over this API.",
    scope: "admin:read",
    method: "GET",
    path: "/users/{userId}",
    successStatus: 200,
    successDescription: "The user.",
    input: z.object({ params: adminUserIdParamSchema }),
    output: adminUserSchema,
  }),
  adminSetUserRole: adminOperation({
    operationId: "adminSetUserRole",
    serverAction: false,
    tags: [ADMIN_API_TAGS.users],
    summary: "Change a user's role",
    description: "Promotes a user to `admin` or demotes them to `user`. Demoting revokes every internal API " +
      "key that user holds, because each admin request re-reads the role and those keys are not " +
      "visible outside the admin panel they would no longer be able to open. Every session and " +
      "cached bearer credential is refreshed immediately. A caller can demote themselves; the " +
      "next request with this credential will be refused, and this credential is revoked too if " +
      "it is an internal key.",
    scope: "admin:write",
    method: "PUT",
    path: "/users/{userId}/role",
    successStatus: 200,
    successDescription: "The updated user.",
    input: z.object({ params: adminUserIdParamSchema, body: adminSetUserRoleSchema }),
    output: adminUserSchema,
    errorDescriptions: { PRECONDITION_FAILED: "The account is banned; unban it before promoting it." },
  }),
  adminBanUser: adminOperation({
    operationId: "adminBanUser",
    serverAction: false,
    tags: [ADMIN_API_TAGS.users],
    summary: "Ban a user",
    description: "Suspends one account. The account row stays; the person loses every way to authenticate. " +
      "It revokes all three credential kinds — cookie sessions, API keys, and OAuth grants — " +
      "revokes the pending invitations they sent, and cancels the Stripe subscription of every " +
      "team they own, immediately and with no refund. It deletes nothing, removes no team " +
      "member, and transfers no ownership. Banning an account whose role is `admin` is refused: " +
      "change the role to `user` first. Re-banning an already banned account writes no second " +
      "event and sends no second notice, but repeats every revocation, so it repairs a cleanup " +
      "step that failed the first time. " +
      "`internalReason` is required and is staff-only: it is never sent to the account holder " +
      "by any path. `externalReason` is optional and is the ONLY text the account holder ever " +
      "sees — put triage notes in `internalReason`, or they are published to the person you are " +
      "banning. `sendEmail` defaults to true, so a suspension notice is emailed unless you pass " +
      "false; the notice says the account was suspended even when `externalReason` is absent.",
    scope: "admin:write",
    method: "PUT",
    path: "/users/{userId}/ban",
    successStatus: 200,
    successDescription: "What the ban revoked and cancelled, and whether a notice was queued.",
    input: z.object({ params: adminUserIdParamSchema, body: adminBanUserBodySchema }),
    output: adminBanResultSchema,
    errorDescriptions: { PRECONDITION_FAILED: "The account is an admin, or it is the caller's own account." },
  }),
  adminUnbanUser: adminOperation({
    operationId: "adminUnbanUser",
    serverAction: false,
    tags: [ADMIN_API_TAGS.users],
    summary: "Lift a user's ban",
    description: "Restores sign-in for a suspended account, and restores nothing else. The API keys and " +
      "OAuth grants the ban revoked stay revoked and must be created again; the invitations it " +
      "revoked must be re-sent; any cancelled subscription is gone and the team must subscribe " +
      "again, with no credit for the unused part of the period the ban cut short. Unbanning an " +
      "account that is not banned is a no-op. `internalReason` is required and staff-only; " +
      "`externalReason` is optional and is the only text the account holder ever sees. " +
      "`sendEmail` defaults to true.",
    scope: "admin:write",
    method: "POST",
    path: "/users/{userId}/unban",
    successStatus: 200,
    successDescription: "Whether the ban was lifted, and whether a notice was queued.",
    input: z.object({ params: adminUserIdParamSchema, body: adminUnbanUserBodySchema }),
    output: adminUnbanResultSchema,
  }),
  adminListUserBanEvents: adminOperation({
    operationId: "adminListUserBanEvents",
    serverAction: false,
    tags: [ADMIN_API_TAGS.users],
    summary: "List a user's ban history",
    description: "Returns this account's ban and unban events, newest first and bounded. The log is " +
      "append-only: nothing is ever cleared, so a ban that was later lifted still shows its " +
      "reason and its author, and a repeat offender shows every round. Answers \"has this " +
      "account been banned before, and what for\" without a human opening the admin panel. " +
      "`internalReason` on each event is staff-only and was never sent to the account holder; " +
      "`externalReason` is what they were sent, when `noticeQueuedAt` is set.",
    scope: "admin:read",
    method: "GET",
    path: "/users/{userId}/ban-events",
    successStatus: 200,
    successDescription: "The account's ban history, newest first.",
    input: z.object({ params: adminUserIdParamSchema }),
    output: adminBanEventListSchema,
  })
};
