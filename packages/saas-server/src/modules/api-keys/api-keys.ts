/** @aiPurpose Enforce API Key scope, audience, parent and owner policy with explicit collaborators. */
import "server-only";
import { API_KEY_PREFIX_LIVE, MAX_API_KEYS_PER_TEAM, MAX_API_KEYS_PER_USER } from "@xsaas/app/config/constants.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { toGrantedScopes, type GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { isApiScope, scopesForAudience } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import type { CreateApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/api-key.schema.ts";
import type { ApiKeyService, ApiKeySummary, PublicApiKeySummary, CreateApiKeyParams, IssueApiKeyParams, CreatedApiKey } from "./contracts";
import type { ApiKeyDependencies } from "./ports";
import type { StoredApiKey } from "@xsaas/saas-server/modules/api-keys/model.ts";
import { apiKeyExpiryFromDays, isPublicApiKey, apiKeyAuditActor } from "./rules";
const ESCALATION_DETAIL = "A key cannot be granted scopes the creating credential does not itself hold.";
// Narrowed exactly as the principal resolver narrows, so a key issued before the audience rule
// existed reads with the scopes it can actually use — on the settings page, in the REST listing,
// and during an incident review alike.
function toSummary(row: StoredApiKey): ApiKeySummary {
  return {
    id: row.id,
    name: row.name,
    keyPrefix: row.keyPrefix,
    last4: row.last4,
    scopes: scopesForAudience({ scopes: toGrantedScopes(row.scopes), teamId: row.teamId }),
    teamId: row.teamId,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
    expiresAt: row.expiresAt,
  };
}

// Scopes are stored as a grant snapshot, so an unknown string would silently become a permanent
// no-op grant. Reject it at the boundary and de-duplicate what survives.
function assertValidScopes({
  scopes,
  isAllowedScope,
}: {
  scopes: string[];
  isAllowedScope: (scope: string) => scope is GrantedScope;
}): GrantedScope[] {
  const unique = Array.from(new Set(scopes));

  if (unique.length === 0) {
    throw new ActionError("INPUT_PARSE_ERROR", { key: "Client.Settings.ApiKeys.errorScopesRequired" });
  }

  // A scope outside the door's catalog is not merely unauthorized, it is *unknown*: it fails the
  // same check a typo does, so a public door's refusal says nothing about an internal catalog.
  const valid = unique.filter(isAllowedScope);

  if (valid.length !== unique.length) {
    throw new ActionError("INPUT_PARSE_ERROR", { key: "Client.Settings.ApiKeys.errorInvalidScope" });
  }

  return valid;
}

// A team key is refused every account-level operation whatever its scopes, so granting it one
// writes a permission that can never be exercised. `scopesForAudience` owns the rule; the write
// path refuses what it drops, because dropping silently hands back a weaker key than was asked for.
function assertScopesFitAudience({
  scopes,
  teamId,
}: {
  scopes: GrantedScope[];
  teamId: string | null;
}): void {
  const usable = scopesForAudience({ scopes, teamId });

  if (usable.length === scopes.length) {
    return;
  }

  const refused = scopes.filter((scope) => !usable.includes(scope));

  throw new ActionError("INPUT_PARSE_ERROR", {
    key: "Client.Settings.ApiKeys.errorTeamKeyAccountScope",
    params: { scopes: refused.join(", ") },
  });
}

// No privilege escalation: a bearer credential can only ever mint a key that is a subset of
// itself. A cookie session (no principal, or `scopes: null`) may grant the whole catalog.
function assertNoScopeEscalation({ scopes, principal }: { scopes: GrantedScope[]; principal: ApiPrincipal | undefined }): void {
  const granted = principal?.scopes;

  if (!granted) {
    return;
  }

  if (scopes.some((scope) => !granted.includes(scope))) {
    throw new ActionError("FORBIDDEN", ESCALATION_DETAIL);
  }
}

/** @aiPurpose Bind API Key policy. @aiUsage Construction performs no I/O; each operation resolves its live authority. */
export function createApiKeyService({ repo, access, feature, maintenance, now, createId, generate, deleteCache }: ApiKeyDependencies): ApiKeyService {
  return { createApiKeyFromInput, createApiKey, issueApiKey, listUserApiKeys, listOwnInternalApiKeys,
    listTeamApiKeys, updateApiKeyScopes, revokeApiKey };
  function auditActor(userId: string) {
    return apiKeyAuditActor({ userId, principal: access.getBearerPrincipal() });
  }
  function createApiKeyFromInput(input: CreateApiKeySchema) {
    return createApiKey({
      teamId: input.teamId ?? null,
      name: input.name,
      scopes: input.scopes,
      expiresAt: apiKeyExpiryFromDays({ days: input.expiresInDays, now: now() }),
    });
  }

  /**
   * The public door. Mints from the public catalog and nothing else, so the settings action, the REST
   * route, and MCP all refuse an unknown scope name without knowing another catalog exists.
   */
  function createApiKey(params: CreateApiKeyParams): Promise<CreatedApiKey> {
    return issueApiKey({ ...params, isAllowedScope: isApiScope, keyPrefix: API_KEY_PREFIX_LIVE });
  }

  // Self-authenticating like its siblings: creation policy lives here, not in the transport, so every
  // write path (settings action, REST, MCP, the admin panel) mints keys under the same rules. The
  // catalog is the one thing a door decides for itself; everything below applies to all of them.
  async function issueApiKey({
    teamId = null,
    name,
    scopes,
    expiresAt = null,
    isAllowedScope,
    keyPrefix,
  }: IssueApiKeyParams): Promise<CreatedApiKey> {
    const session = await access.requireVerifiedEmail();
    await feature.requireApiKeysEnabled();
    const validScopes = assertValidScopes({ scopes, isAllowedScope });

    // Minting credentials is account-level: a team key must not be able to widen its own audience
    // by issuing a key for another team, or a personal one. The route declares this too.
    access.assertAccountAudience();
    assertNoScopeEscalation({ scopes: validScopes, principal: access.getBearerPrincipal() });
    assertScopesFitAudience({ scopes: validScopes, teamId });

    const parentPrincipal = access.getBearerPrincipal();
    if (parentPrincipal?.kind === "api-key") {
      const parent = await repo.findLiveParent({ keyId: parentPrincipal.keyId, userId: parentPrincipal.userId, now: now() });
      if (!parent) {
        throw new ActionError("NOT_AUTHORIZED", "The parent API Key is no longer active.");
      }
      if (parent.expiresAt && (!expiresAt || expiresAt > parent.expiresAt)) {
        throw new ActionError("PRECONDITION_FAILED", "A child API Key cannot outlive its parent credential.");
      }
    }

    if (teamId) {
      await access.requireTeamPermission(teamId);
    }

    const userId = session.userId;
    const id = `akey_${createId()}`;
    const issuedAt = now();
    const generated = await generate({ prefix: keyPrefix });
    const inserted = await repo.insertWithAudit({ id, userId, teamId, name, generated, scopes: validScopes,
      expiresAt, now: issuedAt, auditAt: now(), actor: auditActor(userId) });

    if (!inserted) {
      throw new ActionError("PRECONDITION_FAILED", teamId
        ? { key: "Client.Settings.ApiKeys.errorTeamLimitReached", params: { max: MAX_API_KEYS_PER_TEAM } }
        : { key: "Client.Settings.ApiKeys.errorUserLimitReached", params: { max: MAX_API_KEYS_PER_USER } });
    }

    return {
      secret: generated.secret,
      key: {
        id,
        name,
        keyPrefix: generated.prefix,
        last4: generated.last4,
        scopes: validScopes,
        teamId,
        createdAt: inserted.createdAt,
        lastUsedAt: null,
        expiresAt: expiresAt ?? null,
      },
    };
  }

  // Only keys the owner can still use. A dead key — revoked or past its expiry — is not something
  // anyone can act on, and showing an expired one next to a live one with nothing but a date to tell
  // them apart is what made a dead key read as working. The admin team listing filters the same way.
  async function listPersonalApiKeys(): Promise<ApiKeySummary[]> {
    const session = await access.requireVerifiedEmail();
    const rows = await repo.listPersonal({ userId: session.userId, now: now() });

    return rows.map(toSummary);
  }

  /**
   * The owner-facing listing: account settings and `GET /api/v1/api-keys` both read it.
   *
   * Keys carrying a scope outside the public catalog are excluded, and that exclusion is load-bearing
   * rather than cosmetic. This response is reachable with `api-keys:read`, which a third-party OAuth
   * client can hold — listing an internal key here would publish the internal scope names to exactly
   * the audience the separate catalog exists to keep them from. Those keys are managed in the admin
   * panel. Platform customer-key tooling applies the same public/internal separation.
   */
  async function listUserApiKeys(): Promise<PublicApiKeySummary[]> {
    return (await listPersonalApiKeys()).filter(isPublicApiKey);
  }

  /** The complement, for the admin panel. Gated by `listAdminApiKeys`, which proves admin first. */
  async function listOwnInternalApiKeys(): Promise<ApiKeySummary[]> {
    return (await listPersonalApiKeys()).filter((key) => !isPublicApiKey(key));
  }

  /**
   * A team key can never hold an internal scope — those are account-only, so `toSummary` already
   * narrows them away for any row with a `teamId`. The filter states that rather than assuming it,
   * which is also what lets this return the type the team settings picker needs.
   */
  async function listTeamApiKeys({
    teamId,
  }: {
    teamId: string;
  }): Promise<PublicApiKeySummary[]> {
    await access.requireTeamPermission(teamId);
    const rows = await repo.listTeam({ teamId, now: now() });

    return rows.map(toSummary).filter(isPublicApiKey);
  }

  // Re-scoping is a write on a live credential, so it answers to the same policy minting one does:
  // account audience, no escalation, and the caller's team permission when the key belongs to a team.
  async function updateApiKeyScopes({
    keyId,
    scopes,
  }: {
    keyId: string;
    scopes: string[];
  }): Promise<ApiKeySummary> {
    const session = await access.requireVerifiedEmail();
    await feature.requireApiKeysEnabled();
    const validScopes = assertValidScopes({ scopes, isAllowedScope: isApiScope });

    access.assertAccountAudience();
    assertNoScopeEscalation({ scopes: validScopes, principal: access.getBearerPrincipal() });

    const key = await repo.findManaged({ keyId });

    // Same response for "not yours", "does not exist", and "already revoked" so key ids cannot be
    // probed, and so a revoked row stays as unactionable as it is invisible.
    if (!key || key.revokedAt || (!key.teamId && key.userId !== session.userId)) {
      throw new ActionError("NOT_FOUND", { key: "Client.Settings.ApiKeys.errorKeyNotFound" });
    }

    assertScopesFitAudience({ scopes: validScopes, teamId: key.teamId });

    // Defense in depth: no UI offers this, but a caller that knows a key id reaches here, and this
    // path can only express public scopes, so re-scoping an internal key would silently strip it.
    // Classified exactly as the listings classify it, so what is shown and what is allowed agree.
    if (!isPublicApiKey(toSummary(key))) {
      throw new ActionError("FORBIDDEN", { key: "Client.Settings.ApiKeys.errorKeyNotEditable" });
    }

    if (key.teamId) {
      await access.requireTeamPermission(key.teamId);
    }

    const replaced = await repo.replaceScopesWithAudit({ keyId, scopes: validScopes, actor: auditActor(session.userId), now: now() });
    if (!replaced) {
      throw new ActionError("NOT_FOUND", { key: "Client.Settings.ApiKeys.errorKeyNotFound" });
    }

    // Legacy KV cleanup is post-commit; authorization always reads current D1 state.
    await deleteCache({ keyHash: key.keyHash }).catch((error: unknown) => {
      console.error("API key legacy cache cleanup failed", error);
    });

    return toSummary({ ...key, scopes: validScopes });
  }

  /**
   * Revoke one key on its owner's instruction: the row leaves D1 and the snapshot leaves KV, now.
   *
   * A revoked key was never readable anywhere — every listing filters it, authentication refuses it,
   * and `unbanUser` never restores one — so a tombstone would only be data nobody can reach. This
   * runs the one bulk path, so a ban, a demotion, and an owner revoke all stamp then delete alike.
   */
  async function revokeApiKey({ keyId }: { keyId: string }): Promise<{ success: true }> {
    const session = await access.requireVerifiedEmail();
    const key = await repo.findOwner({ keyId });

    // Same response for "not yours" and "does not exist" so key ids cannot be probed. A key this
    // path already deleted answers the same way, which is the honest answer once the row is gone.
    if (!key || (!key.teamId && key.userId !== session.userId)) {
      throw new ActionError("NOT_FOUND", { key: "Client.Settings.ApiKeys.errorKeyNotFound" });
    }

    if (key.teamId) {
      await access.requireTeamPermission(key.teamId);
    }

    await maintenance.deleteApiKeysByIds({ ids: [key.id], actor: auditActor(session.userId) });

    return { success: true };
  }
}
