import type { BillingTarget } from "../catalog/contracts";
import type { CatalogRegistry } from "../catalog/registry";
import { combineGrantedEntitlements } from "../catalog/resolve";
import type { ActiveGrant, EntitlementSummary } from "./contracts";

function sameTarget({ first, second }: { first: BillingTarget; second: BillingTarget }): boolean {
  return first.workspaceId === second.workspaceId && first.resource?.kind === second.resource?.kind && first.resource?.id === second.resource?.id;
}

/** @aiPurpose Classify the original grant window consistently in entitlements and source history. @aiUsage Pass persisted grant times and a trusted clock; revocation takes precedence. */
export function grantStatus({ grant, now }: { grant: Pick<ActiveGrant, "revokedAt" | "startsAt" | "expiresAt">; now: number }): "scheduled" | "active" | "expired" | "revoked" {
  if (grant.revokedAt !== null && grant.revokedAt <= now) {
    return "revoked";
  }
  if (grant.startsAt > now) {
    return "scheduled";
  }
  return grant.expiresAt !== null && grant.expiresAt <= now ? "expired" : "active";
}

export function selectEntitlements({ target, grants, now, registry }: {
  target: BillingTarget;
  grants: readonly ActiveGrant[];
  now: number;
  registry: CatalogRegistry;
}): EntitlementSummary {
  const scoped = grants.filter((grant) => sameTarget({ first: grant.target, second: target }))
    .map((grant) => ({ ...grant, status: grantStatus({ grant, now }) }));
  const active = scoped.filter((grant) => grant.status === "active" && grant.kind !== "credit_grant");
  const combined = combineGrantedEntitlements({ registry, effects: active.map((grant) => ({ definition: grant.entitlementRef, mode: grant.mode, amount: grant.amount })) });
  return { target, grants: scoped, entitlements: combined.map((entry) => ({ ref: entry.definitions[0], definitions: entry.definitions,
    kind: entry.kind, amount: entry.kind === "feature" ? 1 : entry.amount,
    grantIds: active.filter((grant) => grant.entitlementRef.id === entry.id).map((grant) => grant.id) })) };
}
