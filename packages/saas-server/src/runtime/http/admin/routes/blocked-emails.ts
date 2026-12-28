import "server-only";
import type { BlockedEmailAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";

import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminBlockedEmailContract } from "@xsaas/saas-server/contracts/admin/blocked-emails.ts";
import { type AdminBlockedEmail, type AdminBlockedEmailPage } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { adminBlockedEmailListSchema, adminBlockedEmailSchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
function toBlockedEmailResponse(entry: AdminBlockedEmail): z.output<typeof adminBlockedEmailSchema> {
  return {
    id: entry.id,
    kind: entry.kind,
    value: entry.value,
    pattern: entry.pattern,
    reason: entry.reason,
    createdByUserId: entry.createdByUserId,
    createdAt: entry.createdAt.toISOString(),
  };
}
function toBlockedEmailListResponse(page: AdminBlockedEmailPage): z.output<typeof adminBlockedEmailListSchema> {
  return {
    entries: page.entries.map(toBlockedEmailResponse),
    totalCount: page.totalCount,
    page: page.page,
    pageSize: page.pageSize,
    totalPages: page.totalPages,
  };
}
// The blocklist governs account CREATION only. An account that already exists is stopped by a ban
// (`adminBanUser`), never by an entry here — every tool description below repeats that, because it
// is the single rule an agent has to get right to use both features correctly.
const adminBlockedEmailImplementation = implement(adminBlockedEmailContract).$context<AdminBlockedEmailContext>().use(operationMiddleware);
export const adminBlockedEmailRouter = adminBlockedEmailImplementation.router({
  adminListBlockedEmails: adminBlockedEmailImplementation.adminListBlockedEmails.handler(async ({ input: request, context }) => {
    return toBlockedEmailListResponse(await context.blocklist.listBlockedEmails(request.query));
  }),
  adminCreateBlockedEmail: adminBlockedEmailImplementation.adminCreateBlockedEmail.handler(async ({ input: request, context }) => {
    const entry = await context.blocklist.createBlockedEmail({
      ...request.body,
      createdByUserId: context.actorId,
    });
    return toBlockedEmailResponse(entry);
  }),
  adminDeleteBlockedEmail: adminBlockedEmailImplementation.adminDeleteBlockedEmail.handler(async ({ input: request, context }) => {
    return await context.blocklist.deleteBlockedEmail(request.params).catch((error: unknown) => {
      if (error instanceof ActionError && !error.messageKey && error.code === "NOT_FOUND") {
        throw new ActionError(error.code, { key: "Client.Admin.Feedback.blockedEntryNotFound" });
      }
      throw error;
    });
  })
});

interface AdminBlockedEmailContext {
  actorId: string;
  operation: OperationContext;
  blocklist: BlockedEmailAdministration;
}
