import "server-only";

import ms from "ms";

import type { ApiKeyAuthorityRepo, ApiKeyAuthorityLookup } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import { createApiKeyFeaturePolicy } from "@xsaas/saas-server/modules/api-keys/feature.ts";
import { getRuntimeFeatures } from "@xsaas/app/config/features/runtime.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { isBanned } from "@xsaas/saas-server/modules/account/ban.ts";
import { toApiAudience, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { toGrantedScopes } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { scopesForAudience } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { looksLikeApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { deleteApiKeySnapshot, reviveUserDates, tracePrincipalResolve } from "@xsaas/saas-cloudflare/runtime/kv-principal-cache.ts";
import type { AppSession } from "@xsaas/saas-vinext/utils/session.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import type { SessionIdentityReader } from "@xsaas/saas-vinext/utils/session-user.ts";

// `lastUsedAt` is a throttled usage hint, separate from immutable mutation history.
export const LAST_USED_UPDATE_INTERVAL_MS = ms("5m");

// Mirrors TEAM_SESSION_REFRESH_BATCH_SIZE: KV fan-out for one user's credentials stays bounded.
const API_KEY_PURGE_BATCH_SIZE = 5;
const API_KEY_OUTCOMES = {
  ok: "ok", malformed: "malformed", notFound: "not_found", revoked: "revoked", expired: "expired",
  userNotFound: "user_not_found", banned: "banned", disabled: "disabled",
} as const;

interface CurrentApiKey {
  keyId: string;
  userId: string;
  teamId: string | null;
  scopes: string[];
  user: AppSession["user"];
  teams: AppSession["teams"];
}

function toPrincipal(cached: CurrentApiKey): ApiPrincipal {
  return {
    kind: "api-key",
    userId: cached.userId,
    user: reviveUserDates(cached.user),
    teams: cached.teams,
    // Fail closed twice: a scope neither catalog knows about grants nothing, and neither does an
    // account-only scope on a team key — including one granted before that became a rule. This
    // resolver admits the internal catalog; `assertAdminPrincipal` gates every use of it.
    scopes: scopesForAudience({ scopes: toGrantedScopes(cached.scopes), teamId: cached.teamId }),
    // The stored `teamId` is the key's audience: a team key may only ever act on that team.
    audience: toApiAudience(cached.teamId),
    keyId: cached.keyId,
  };
}

// The bearer hot path. Invalid credentials return null; authoritative storage failures throw 503.
export function readApiKeyPrincipal({ secret, identity, repo, touch }: ApiKeyPrincipalDependencies & { secret: string }): Promise<ApiPrincipal | null> {
  return tracePrincipalResolve({
    credentialKind: "api_key",
    resolve: () => resolveApiKeyPrincipal({ secret, identity, repo, touch }),
  });
}

async function resolveApiKeyPrincipal({ secret, identity, repo, touch }: ApiKeyPrincipalDependencies & { secret: string }): Promise<ApiKeyResolution> {
  if (!looksLikeApiKey(secret)) {
    return { principal: null, outcome: API_KEY_OUTCOMES.malformed };
  }

  return resolveCurrentApiKey({ where: { keyHash: await hashToken(secret) }, identity, repo, touch });
}

/** Refresh provider props and each inherited MCP dispatch; neither carries authoritative grants. */
export async function refreshApiKeyPrincipal({ principal, identity, repo, touch }: ApiKeyPrincipalDependencies & { principal: ApiPrincipal }): Promise<ApiPrincipal | null> {
  if (principal.kind !== "api-key") {
    return principal;
  }
  const resolved = await resolveCurrentApiKey({
    where: { id: principal.keyId, userId: principal.userId }, teams: principal.teams, identity, repo, touch,
  });
  return resolved.principal;
}

// Primary D1 decides every admission. Mutations committed before authentication starts are visible;
// already admitted in-flight work may finish. Legacy KV snapshots are never read or written here.
async function resolveCurrentApiKey(input: CurrentApiKeyLookup): Promise<ApiKeyResolution> {
  if (!await createApiKeyFeaturePolicy({ readEnabled: async () => (await getRuntimeFeatures()).apiKeys.enabled }).areApiKeysEnabled()) {
    return { principal: null, outcome: API_KEY_OUTCOMES.disabled };
  }
  try {
    return await readCurrentApiKey(input);
  } catch (error) {
    if (error instanceof ActionError) {
      throw error;
    }
    const unavailable = new ActionError("SERVICE_UNAVAILABLE", { key: "Client.Settings.ApiKeys.errorFeatureUnavailable" });
    unavailable.cause = error;
    throw unavailable;
  }
}

async function readCurrentApiKey({ where, teams, identity, repo, touch }: CurrentApiKeyLookup): Promise<ApiKeyResolution> {
  const key = await repo.findCurrent(where);

  if (!key) {
    return { principal: null, cache: "miss", outcome: API_KEY_OUTCOMES.notFound };
  }
  if (key.revokedAt) {
    return { principal: null, cache: "miss", outcome: API_KEY_OUTCOMES.revoked };
  }
  if (key.expiresAt && key.expiresAt.getTime() <= Date.now()) {
    return { principal: null, cache: "miss", outcome: API_KEY_OUTCOMES.expired };
  }

  // Bearer services authorize teams from D1. No team listing/provisioning is needed for admission.
  const user = await identity.getUserFromDB(key.userId);

  if (!user) {
    return { principal: null, cache: "miss", outcome: API_KEY_OUTCOMES.userNotFound };
  }
  if (isBanned(user)) {
    return { principal: null, cache: "miss", outcome: API_KEY_OUTCOMES.banned };
  }

  const current: CurrentApiKey = {
    keyId: key.id,
    userId: key.userId,
    teamId: key.teamId,
    scopes: key.scopes,
    user,
    teams: teams ?? [],
  };

  // Current D1 time and the application throttle both bound this best-effort usage hint.
  if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() >= LAST_USED_UPDATE_INTERVAL_MS) {
    touch(key.id);
  }
  return { principal: toPrincipal(current), cache: "miss", outcome: API_KEY_OUTCOMES.ok };
}

export async function deleteApiKeyCache({ keyHash }: { keyHash: string }): Promise<void> {
  await deleteApiKeySnapshot({ keyHash });
}

// D1 is the index the KV key space cannot be: `api_key_user_id_idx` already maps a user to every
// hash their snapshots are keyed by, and a row cannot lose a write to a concurrent one. Revoked
// rows are included deliberately — re-deleting a gone snapshot is free, missing a live one is not.
export async function purgeUserApiKeyCache({ userId, repo }: { userId: string; repo: ApiKeyAuthorityRepo }): Promise<void> {
  const keys = await repo.listUserHashes({ userId });

  await mapInBatches({
    items: keys,
    batchSize: API_KEY_PURGE_BATCH_SIZE,
    fn: ({ keyHash }) => deleteApiKeySnapshot({ keyHash }),
  });
}

interface ApiKeyResolution {
  principal: ApiPrincipal | null;
  /** Legacy tracing vocabulary: current D1 admission always reports a cache miss. */
  cache?: "miss";
  outcome: typeof API_KEY_OUTCOMES[keyof typeof API_KEY_OUTCOMES];
}

interface CurrentApiKeyLookup extends ApiKeyPrincipalDependencies {
  where: ApiKeyAuthorityLookup;
  teams?: AppSession["teams"];
}

export interface ApiKeyPrincipalDependencies {
  repo: ApiKeyAuthorityRepo;
  identity: Pick<SessionIdentityReader, "getUserFromDB">;
  touch(keyId: string): void;
}
