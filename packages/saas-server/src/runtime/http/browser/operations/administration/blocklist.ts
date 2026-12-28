/** @aiPurpose Bind blocklist browser operations while preserving native domain and browser effects. */
import "server-only";
import type { BlockedEmailAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts"

const implementation = implement({ createBlockedEmail: administrationContract.createBlockedEmail, countMatchingUsers: administrationContract.countMatchingUsers }).$context<{ operation: OperationContext; blocklist: BlockedEmailAdministration; actorId: string; }>().use(operationMiddleware);

/** @aiPurpose Share the blocklist implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationBlocklistRouter = implementation.router({
  createBlockedEmail: implementation.createBlockedEmail.handler(async ({ input, context }) => {
    return await context.blocklist.createBlockedEmail({ ...input, createdByUserId: context.actorId }).catch((error: unknown) => {
      if (error instanceof ActionError && !error.messageKey) {
        if (error.code === "CONFLICT") {
          throw new ActionError(error.code, {
            key: "Client.Admin.Feedback.blockedPatternExists",
            params: { pattern: input.pattern },
          })
        }
        if (error.code === "INPUT_PARSE_ERROR") {
          throw new ActionError(error.code, { key: "Client.Validation.invalidEmailPattern" })
        }
        if (error.code === "INTERNAL_SERVER_ERROR") {
          throw new ActionError(error.code, { key: "Client.Admin.Feedback.blockedEntryCreateFailed" })
        }
      }
      throw error
    })
  }),
  countMatchingUsers: implementation.countMatchingUsers.handler(async ({ input, context }) => {
    const count = await context.blocklist.countUsersMatchingPattern(input).catch((error: unknown) => {
      if (error instanceof ActionError && !error.messageKey && error.code === "INPUT_PARSE_ERROR") {
        throw new ActionError(error.code, { key: "Client.Validation.invalidEmailPattern" })
      }
      throw error
    })

    return { count }
  }),
});
