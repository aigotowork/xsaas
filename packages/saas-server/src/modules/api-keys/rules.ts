/** @aiPurpose Define public catalog classification and explicit-time expiry. */
import type { ApiKeyAuditActor } from "./audit-contracts";
import type { ApiKeySummary, PublicApiKeySummary } from "./contracts";
import { isApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
const DAY_IN_MS = 24 * 60 * 60 * 1000;
/** @aiPurpose Derive expiry from trusted server time. @aiUsage Supply the same clock used for the command. */
export function apiKeyExpiryFromDays({ days, now }: { days?: number | null; now: Date }): Date | null {
  return days ? new Date(now.getTime() + days * DAY_IN_MS) : null;
}
export function isPublicApiKey(key: ApiKeySummary): key is PublicApiKeySummary {
  return key.scopes.every(isApiScope);
}

export function apiKeyAuditActor({ userId, principal }: { userId: string; principal: ApiPrincipal | undefined }): ApiKeyAuditActor {
  return {
    actorKind: principal?.kind === "api-key" ? "api-key" : "user",
    actorId: principal?.kind === "api-key" ? principal.keyId : userId,
    reason: null,
  };
}

