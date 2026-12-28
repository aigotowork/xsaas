import "server-only";
import { implement } from "@orpc/server";
import { meContract } from "@xsaas/saas-server/contracts/public/me.ts";
import { toIsoString, toNullableIsoString } from "@xsaas/saas-server/runtime/utils/formatting/iso-timestamp.ts";
import type { AccountService } from "@xsaas/saas-server/modules/account/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { meSchema, type sessionSchema } from "@xsaas/saas-server/modules/api/schemas/me.schema.ts";
import type { SessionWithMeta } from "@xsaas/saas-server/contracts/types.ts";
import type { AppSession } from "@xsaas/saas-server/modules/identity/sessions/model.ts";
// Typed against the documented schema: a field renamed on one side without the other is a
// compile error, not a wrong public document that still passes CI.
function toMeDto(user: AppSession["user"]): z.output<typeof meSchema> {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    role: user.role,
    avatar: user.avatar ?? null,
    preferredLocale: user.preferredLocale ?? null,
    emailVerified: toNullableIsoString(user.emailVerifiedAt),
    createdAt: toIsoString(user.createdAt),
    updatedAt: toIsoString(user.updatedAt),
  };
}
// Deliberately narrow: enough to recognize a device in a list, nothing that would help an
// attacker fingerprint one. The raw user-agent and IP stay server-side.
function toSessionDto(session: SessionWithMeta): z.output<typeof sessionSchema> {
  return {
    id: session.id,
    createdAt: toIsoString(session.createdAt),
    expiresAt: toIsoString(session.expiration ?? session.expiresAt),
    isCurrentSession: session.isCurrentSession,
    authenticationType: session.authenticationType ?? null,
    country: session.country ?? null,
    city: session.city ?? null,
    browser: session.parsedUserAgent?.browser?.name ?? null,
    os: session.parsedUserAgent?.os?.name ?? null,
    deviceType: session.parsedUserAgent?.device?.type ?? null,
  };
}
const meImplementation = implement(meContract).$context<{ operation: OperationContext; account: AccountService }>().use(operationMiddleware);
export const meRouter = meImplementation.router({
  getMe: meImplementation.getMe.handler(async ({ context }) => {
    return toMeDto(await context.account.profile.getCurrentUser());
  }),
  updateMe: meImplementation.updateMe.handler(async ({ input: request, context }) => {
    const input = request.body;
    const { user } = await context.account.profile.updateUserProfile(input);
    return toMeDto(user);
  }),
  listMySessions: meImplementation.listMySessions.handler(async ({ context }) => {
    const sessions = await context.account.sessions.getUserSessions();
    return sessions.map(toSessionDto);
  }),
  revokeMySession: meImplementation.revokeMySession.handler(async ({ input: request, context }) => {
    const { sessionId } = request.params;
    return await context.account.sessions.revokeUserSession({ sessionId });
  })
});
