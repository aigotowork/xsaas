import "server-only";
import type { UserAdministration, AccountBanAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";


import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminUserContract } from "@xsaas/saas-server/contracts/admin/users.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { type AdminUserPage, type AdminUserSummary, type BanUserResult, type UnbanUserResult, type UserBanEvent } from "@xsaas/saas-server/modules/account/administration/index.ts";

import { adminBanEventListSchema, adminBanResultSchema, adminUnbanResultSchema, adminUserListSchema, adminUserSchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
// Dates cross the wire as ISO strings, so the service's `Date` fields are mapped once here rather
// than in each handler.
function toUserResponse(user: AdminUserSummary): z.output<typeof adminUserSchema> {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt.toISOString(),
    lastActiveAt: user.lastActiveAt ? user.lastActiveAt.toISOString() : null,
    bannedAt: user.bannedAt ? user.bannedAt.toISOString() : null,
  };
}
function toBanResultResponse(result: BanUserResult): z.output<typeof adminBanResultSchema> {
  return {
    userId: result.userId,
    bannedAt: result.bannedAt.toISOString(),
    alreadyBanned: result.alreadyBanned,
    revokedApiKeyCount: result.revokedApiKeyCount,
    revokedGrantCount: result.revokedGrantCount,
    revokedInvitationCount: result.revokedInvitationCount,
    cancelledSubscriptionCount: result.cancelledSubscriptionCount,
    subscriptionCancellationFailedCount: result.subscriptionCancellationFailedCount,
    noticeOutcome: result.noticeOutcome,
  };
}
function toUnbanResultResponse(result: UnbanUserResult): z.output<typeof adminUnbanResultSchema> {
  return {
    userId: result.userId,
    wasNotBanned: result.wasNotBanned,
    cancelledSubscriptionCount: result.cancelledSubscriptionCount,
    noticeOutcome: result.noticeOutcome,
  };
}
function toBanEventListResponse(events: UserBanEvent[]): z.output<typeof adminBanEventListSchema> {
  return {
    events: events.map((event) => ({
      id: event.id,
      action: event.action,
      internalReason: event.internalReason,
      externalReason: event.externalReason,
      actorUserId: event.actorUserId,
      actorName: event.actorName,
      noticeQueuedAt: event.noticeQueuedAt ? event.noticeQueuedAt.toISOString() : null,
      cancelledSubscriptionCount: event.cancelledSubscriptionCount,
      createdAt: event.createdAt.toISOString(),
    })),
  };
}
function toUserListResponse(page: AdminUserPage): z.output<typeof adminUserListSchema> {
  return {
    users: page.users.map(toUserResponse),
    totalCount: page.totalCount,
    page: page.page,
    pageSize: page.pageSize,
    totalPages: page.totalPages,
  };
}
const adminUserImplementation = implement(adminUserContract).$context<AdminUserContext>().use(operationMiddleware);
export const adminUserRouter = adminUserImplementation.router({
  adminListUsers: adminUserImplementation.adminListUsers.handler(async ({ input: request, context }) => {
    return toUserListResponse(await context.users.listAdminUsers(request.query));
  }),
  adminGetUser: adminUserImplementation.adminGetUser.handler(async ({ input: request, context }) => {
    const { userId } = request.params;
    return toUserResponse(await context.users.getAdminUserSummary({ userId }));
  }),
  adminSetUserRole: adminUserImplementation.adminSetUserRole.handler(async ({ input: request, context }) => {
    const { userId } = request.params;
    const { role } = request.body;
    return toUserResponse(await context.users.setUserRole({ userId, role }));
  }),
  adminBanUser: adminUserImplementation.adminBanUser.handler(async ({ input: request, context }) => {
    const { userId } = request.params;
    return toBanResultResponse(await context.bans.banUser({
      userId,
      ...request.body,
      actorUserId: context.actorId,
    }));
  }),
  adminUnbanUser: adminUserImplementation.adminUnbanUser.handler(async ({ input: request, context }) => {
    const { userId } = request.params;
    return toUnbanResultResponse(await context.bans.unbanUser({
      userId,
      ...request.body,
      actorUserId: context.actorId,
    }));
  }),
  adminListUserBanEvents: adminUserImplementation.adminListUserBanEvents.handler(async ({ input: request, context }) => {
    const { userId } = request.params;
    return toBanEventListResponse(await context.bans.listUserBanEvents({ userId }));
  })
});

interface AdminUserContext {
  actorId: string;
  operation: OperationContext;
  users: UserAdministration;
  bans: AccountBanAdministration;
}
