/** @aiPurpose Bind blocklist-list browser operations while preserving native domain and browser effects. */
import "server-only";
import type { BlockedEmailAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ getBlockedEmails: administrationContract.getBlockedEmails }).$context<{ operation: OperationContext; blocklist: BlockedEmailAdministration; }>().use(operationMiddleware);

/** @aiPurpose Share the blocklist-list implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationBlocklistListRouter = implementation.router({
  getBlockedEmails: implementation.getBlockedEmails.handler(async ({ input, context }) => {
    return context.blocklist.listBlockedEmails(input)
  }),
});
