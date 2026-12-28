/** @aiPurpose Compose current durable and legacy entitlements after exact-target payment and grant recovery. */
import "server-only";
import { getPlanAccessExpiresAt, getTeamEntitlements } from "@xsaas/saas-server/modules/billing/entitlements/team-plan.ts";
import { fromStoredAddonQuantities } from "@xsaas/app/config/constants/addons.ts";
import { type CommerceRuntime } from "../commerce/runtime";
import { createBillingLedger } from "../ledger/index";
import type { GrantRecord } from "../ledger/contracts";
import { sameRef } from "../commerce/bindings";
import { resolveLegacyPackages } from "../catalog/resolve";
import type { CatalogRegistry } from "../catalog/registry";
import type { BillingTarget, DefinitionRef } from "../catalog/contracts";
import { ensureDueGrants } from "../fulfillment/service";
import { recoverPaidPurchases } from "../commerce/payments";
import { selectEntitlements } from "./selector";
import type { ActiveGrant, EntitlementCheck, EntitlementSummary, LegacyBillingTeam } from "./contracts";



/** @aiPurpose Evaluate current exact-target rights with the existing recovery behavior. @aiUsage Authorized customer reads and admission. */
export async function getSummary({ target, now, runtime, legacyTeam }: { target: BillingTarget; now?: number; runtime: CommerceRuntime; legacyTeam?: LegacyBillingTeam }): Promise<EntitlementSummary> {
  return (await getSummaryWithSources({ target, now, runtime, legacyTeam })).summary;
}

/** @aiPurpose Read current entitlements and their durable source records once. @aiUsage Exact customer detail; preserves getSummary recovery semantics and legacy provenance. */
export async function getSummaryWithSources({ target, now, runtime, legacyTeam }: {
  target: BillingTarget; now?: number; runtime: CommerceRuntime; legacyTeam?: LegacyBillingTeam;
}): Promise<{ summary: EntitlementSummary; persistedSources: GrantRecord[] }> {
  const context = ({ ...runtime, ...(now === undefined ? {} : { now }) });
  await recoverPaidPurchases({ target, runtime: { ...runtime, now: context.now } });
  await ensureDueGrants({ target, runtime: { ...runtime, now: context.now } });
  const persistedSources = await readStoredGrants({ target, context });
  const grants: ActiveGrant[] = persistedSources.map((grant) => ({ id: grant.grantId, target: grant.target, packageRef: grant.packageRef, entitlementRef: grant.definition,
    effectId: grant.effectId, kind: grant.kind === "credit" ? "credit_grant" : grant.kind,
    mode: grant.mode, amount: grant.amount, startsAt: grant.startsAt, expiresAt: grant.expiresAt, revokedAt: grant.revokedAt, sourceId: grant.sourceId }));
  if (!target.resource) {
    const team = legacyTeam ?? await runtime.repo.entitlements.readLegacyTeam({ workspaceId: target.workspaceId });
    if (team) {
      grants.push(...legacyEntitlementGrants({ target, team, registry: context.registry, now: context.now }));
    }
  }
  return { summary: selectEntitlements({ target, grants, now: context.now, registry: context.registry }), persistedSources };
}

async function readStoredGrants({ target, context }: { target: BillingTarget; context: CommerceRuntime }): Promise<GrantRecord[]> {
  const ledger = createBillingLedger({ repo: context.repo.ledger, now: () => context.now });
  const grants: GrantRecord[] = [];
  let cursor: string | undefined;
  do {
    const page = await ledger.listGrants({ target, limit: 100, cursor });
    grants.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return grants;
}

function legacyEntitlementGrants({ target, team, registry, now }: { target: BillingTarget; team: LegacyBillingTeam; registry: CatalogRegistry; now: number }): ActiveGrant[] {
  const addons = fromStoredAddonQuantities(team.subscriptionAddonIds);
  const legacy = getTeamEntitlements({ planId: team.subscriptionPlanId, subscriptionStatus: team.subscriptionStatus,
    planExpiresAt: team.planExpiresAt, addons, now });
  const accessExpiresAt = legacy.isActive ? getPlanAccessExpiresAt({ planId: team.subscriptionPlanId, planExpiresAt: team.planExpiresAt }) : null;
  const effects = resolveLegacyPackages({ registry, planId: team.subscriptionPlanId, active: legacy.isActive,
    addons, interval: team.subscriptionInterval ?? "month" });
  return effects.flatMap((resolved): ActiveGrant[] => {
    if (resolved.effect.kind === "credit_grant") {
      return [];
    }
    return [{ id: `legacy:${resolved.package.id}:${resolved.effect.id}`, target, packageRef: resolved.package,
      entitlementRef: resolved.effect.entitlement, effectId: resolved.effect.id, kind: resolved.effect.kind,
      mode: "mode" in resolved.effect ? resolved.effect.mode : "base", amount: "amount" in resolved.effect ? resolved.effect.amount * resolved.quantity : 1,
      startsAt: 0, expiresAt: accessExpiresAt, revokedAt: null, sourceId: `legacy:${target.workspaceId}` }];
  });
}

export async function check({ target, entitlementRef, amount = 1, now, runtime }: {
  target: BillingTarget; entitlementRef: DefinitionRef; amount?: number; now?: number; runtime: CommerceRuntime;
}): Promise<EntitlementCheck> {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    return { allowed: false, code: "capacity_exceeded", entitlement: null };
  }
  const summary = await getSummary({ target, now, runtime });
  const entitlement = summary.entitlements.find((item) => item.ref.id === entitlementRef.id && item.definitions.some((ref) => sameRef({ first: ref, second: entitlementRef }))) ?? null;
  if (!entitlement) {
    return { allowed: false, code: "entitlement_missing", entitlement: null };
  }
  const allowed = entitlement.kind === "feature" || amount <= entitlement.amount;
  return { allowed, code: allowed ? "allowed" : "capacity_exceeded", entitlement };
}

export async function getAllowedMeters({ target, runtime }: { target: BillingTarget; runtime: CommerceRuntime }): Promise<DefinitionRef[]> {
  const context = runtime;
  const rows = await runtime.repo.entitlements.listPaidPurchases({ target });
  const meters = new Map<string, DefinitionRef>();
  for (const row of rows) {
    for (const ref of await activePurchaseMeters({ row, context })) {
      meters.set(JSON.stringify(ref), ref);
    }
  }
  if (!target.resource) {
    const team = await runtime.repo.entitlements.readLegacyTeam({ workspaceId: target.workspaceId });
    if (team) {
      for (const ref of legacyMeters({ team, registry: context.registry, now: context.now })) {
        meters.set(JSON.stringify(ref), ref);
      }
    }
  }
  return [...meters.values()];
}

async function activePurchaseMeters({ row, context }: { row: { purchase: import("../commerce/contracts").Purchase; facts: import("../commerce/contracts").PaymentFact[] }; context: CommerceRuntime }): Promise<DefinitionRef[]> {
  const product = context.registry.getProduct(row.purchase.productRef);
  if (product.kind !== "subscription" || (row.purchase.cancelAt !== null && row.purchase.cancelAt <= context.now)) {
    return [];
  }
  const payments = row.facts;
  const active = payments.some((payment) => payment.status === "paid" && payment.coverageStart <= context.now
    && payment.coverageEnd !== null && payment.coverageEnd > context.now
    && !payments.some((other) => other.coverageKey === payment.coverageKey && ["refunded", "disputed"].includes(other.status)));
  return active ? product.meters : [];
}

function legacyMeters({ team, registry, now }: { team: LegacyBillingTeam; registry: CatalogRegistry; now: number }): DefinitionRef[] {
  const legacy = getTeamEntitlements({ planId: team.subscriptionPlanId, subscriptionStatus: team.subscriptionStatus, planExpiresAt: team.planExpiresAt, now });
  const planId = legacy.isActive ? team.subscriptionPlanId ?? "free" : "free";
  const interval = planId === "free" ? "month" : team.subscriptionInterval ?? "month";
  return registry.getProduct({ id: `${planId}-${interval === "year" ? "yearly" : "monthly"}`, revision: 1 }).meters;
}

export async function getWorkspaceLimits({ workspaceId, runtime, legacyTeam }: { workspaceId: string; runtime: CommerceRuntime; legacyTeam?: LegacyBillingTeam }) {
  const { entitlements } = await getSummary({ target: { workspaceId }, runtime, legacyTeam });
  return {
    seats: entitlements.find((entry) => entry.ref.id === "workspace.seats")?.amount ?? 0,
    projects: entitlements.find((entry) => entry.ref.id === "workspace.projects")?.amount ?? 0,
  };
}
