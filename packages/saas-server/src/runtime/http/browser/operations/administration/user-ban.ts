/** @aiPurpose Bind user-ban browser operations while preserving native domain and browser effects. */
import "server-only";
import type { AccountBanAdministration, BlockedEmailAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts"

import { isValidEmailPattern } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts"

const implementation = implement({ banUser: administrationContract.banUser, unbanUser: administrationContract.unbanUser }).$context<{ operation: OperationContext; bans: AccountBanAdministration; blocklist: BlockedEmailAdministration; actorId: string; }>().use(operationMiddleware);

async function blockBannedEmail({
  email,
  internalReason,
  actorUserId,
  blocklist,
}: {
  email: string | null
  internalReason: string
  actorUserId: string
  blocklist: BlockedEmailAdministration
}): Promise<void> {
  // An account with no address, or one the pattern parser does not accept, has nothing to block.
  if (!email || !isValidEmailPattern(email)) {
    return
  }

  await blocklist.createBlockedEmail({
    pattern: email,
    reason: internalReason,
    createdByUserId: actorUserId,
  }).catch((error: unknown) => {
    console.error("Ban follow-up failed: blocklist entry", error)
  })
}

/** @aiPurpose Share the user-ban implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationUserBanRouter = implementation.router({
  banUser: implementation.banUser.handler(async ({ input: { alsoBlockEmail, ...input }, context }) => {
    // The service refuses this too; refusing here as well keeps the panel's message specific.
    if (context.actorId === input.userId) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Admin.Shell.cannotBanSelf" })
    }

    const result = await context.bans.banUser({ ...input, actorUserId: context.actorId }).catch((error: unknown) => {
      if (error instanceof ActionError && !error.messageKey) {
        if (error.code === "NOT_FOUND") {
          throw new ActionError(error.code, { key: "Client.Admin.Feedback.userNotFound" })
        }
        if (error.code === "PRECONDITION_FAILED") {
          // Self-ban is refused above; the remaining service precondition is the admin role.
          throw new ActionError(error.code, { key: "Client.Admin.Feedback.cannotBanAdmin" })
        }
      }
      throw error
    })

    if (alsoBlockEmail && !result.alreadyBanned) {
      await blockBannedEmail({
        email: result.email,
        internalReason: input.internalReason,
        actorUserId: context.actorId,
        blocklist: context.blocklist,
      })
    }

    return result
  }),
  unbanUser: implementation.unbanUser.handler(async ({ input, context }) => {
    const result = await context.bans.unbanUser({ ...input, actorUserId: context.actorId }).catch((error: unknown) => {
      if (error instanceof ActionError && !error.messageKey && error.code === "NOT_FOUND") {
        throw new ActionError(error.code, { key: "Client.Admin.Feedback.userNotFound" })
      }
      throw error
    })

    return result
  }),
});
