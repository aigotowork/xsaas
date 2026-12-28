import "server-only";
import { analyticsContextSyncSchema, analyticsContextTokenSchema } from "@xsaas/saas-server/contracts/schemas/analytics-context.schema.ts";
import { selectAnalyticsAccountBinding, ANALYTICS_DELIVERY } from "../policy/index";
import type { AnalyticsContexts } from "./contracts";
import type { AnalyticsDependencies } from "./ports";

export function createAnalyticsContexts(dependencies: Pick<AnalyticsDependencies, "repo" | "now" | "hashToken">): AnalyticsContexts {
  return {
    async sync(input) {
      if (!analyticsContextSyncSchema.safeParse(input).success) {
        return null;
      }
      const timestamp = dependencies.now();
      const token = await dependencies.hashToken(input.contextToken);
      const previousHash = input.previousToken && input.previousToken !== input.contextToken && analyticsContextTokenSchema.safeParse(input.previousToken).success
        ? await dependencies.hashToken(input.previousToken) : undefined;
      return dependencies.repo.contexts.syncAtomically({ clientId: input.clientId, sessionId: input.sessionId,
        consentRevision: input.consentRevision, userId: input.userId, token, previousHash, now: timestamp });
    },
    async getId({ contextToken, userId }) {
      if (!analyticsContextTokenSchema.safeParse(contextToken).success) {
        return null;
      }
      return dependencies.repo.contexts.getId({ token: await dependencies.hashToken(contextToken), userId, now: dependencies.now() });
    },
    async bindUser({ contextId, userId }) {
      if (!contextId) {
        return false;
      }
      const context = await dependencies.repo.contexts.find(contextId);
      if (!context) {
        return false;
      }
      const decision = selectAnalyticsAccountBinding({ currentUserId: context.userId, targetUserId: userId,
        revokedAt: context.revokedAt, expiresAt: context.expiresAt, now: dependencies.now() });
      return decision === "bind" ? dependencies.repo.contexts.bindUserIfAnonymous({ contextId, userId, now: dependencies.now() }) : decision === "already-bound";
    },
    async read({ contextId, now: timestamp = dependencies.now() }) {
      return contextId ? dependencies.repo.contexts.read({ contextId, now: timestamp }) : null;
    },
    async revoke(contextToken) {
      if (!analyticsContextTokenSchema.safeParse(contextToken).success) {
        return;
      }
      const timestamp = dependencies.now();
      await dependencies.repo.contexts.revoke({ token: await dependencies.hashToken(contextToken), now: timestamp });
    },
    async bindSource({ sourceKey, contextId }) {
      if (!contextId || sourceKey.length === 0 || sourceKey.length > ANALYTICS_DELIVERY.sourceKeyLength) {
        return;
      }
      await dependencies.repo.contexts.bindSource({ sourceKey, contextId, now: dependencies.now() });
    },
    async readSource(sourceKey) {
      return dependencies.repo.contexts.readSource({ sourceKey, now: dependencies.now() });
    },
  };
}
