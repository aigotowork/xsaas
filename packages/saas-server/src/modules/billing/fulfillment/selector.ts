/** @aiPurpose Select immutable grant effects from exact catalog recipes and original grant windows. */
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { BillingTarget, DefinitionRef, DefinitionScope, PackageEffect } from "../catalog/contracts";
import type { CatalogRegistry } from "../catalog/registry";
import type { PaymentFact, Purchase } from "../commerce/contracts";
import { PROMOTION_SYSTEM_ACTOR_ID, type GrantEffect, type GrantFromSourceInput, type GrantPackageInput } from "./contracts";
import type { SourceGrantEffect } from "../ledger/contracts";
import { coveredCycles, quotaWindows } from "./calendar";

const DAY_MS = 86_400_000;

/** @aiPurpose Expand an explicit reward recipe without payment authority. @aiUsage Preview and mutation share this selector; quantity and windows are fixed by the durable Reward. */
export function selectSourceGrant({ input, registry }: { input: GrantFromSourceInput; registry: CatalogRegistry }): GrantEffect[] {
  if (input.source.kind !== "promotion" || !input.source.rewardId.trim() || !Number.isSafeInteger(input.quantity) || input.quantity < 1) {
    throw new ActionError("billing_invalid_grant", "invalid_source_grant");
  }
  const recipe = registry.getPackage(input.packageRef);
  for (const effect of recipe.effects) {
    if (effect.kind === "credit_grant" ? effect.eligibility !== "explicit_grant" || effect.schedule.kind !== "payment_once"
      : effect.validity !== "grant_window") {
      throw new ActionError("billing_invalid_grant", "source_recipe_requires_explicit_grant");
    }
  }
  const selected = selectManualGrant({ registry, input: { target: input.target, packageRef: input.packageRef, startsAt: input.startsAt,
    expiresAt: input.expiresAt, actorId: PROMOTION_SYSTEM_ACTOR_ID, reason: "promotion_reward", requestKey: input.source.rewardId } });
  return selected.map((effect) => {
    const grant: GrantEffect = { ...effect, key: JSON.stringify(["promotion", input.source.rewardId, effect.key]),
      sourceId: input.source.rewardId, sourceKind: "promotion", quantity: input.quantity,
      expiresAt: input.expiresAt === null ? effect.expiresAt : Math.min(effect.expiresAt ?? input.expiresAt, input.expiresAt) };
    selectLedgerEffects({ effect: grant, registry });
    return grant;
  });
}

/** @aiPurpose Validate scaled units once for both planning and ledger application. @aiUsage Reuse the original effect snapshot; never calculate expiry from retry time. */
export function selectLedgerEffects({ effect, registry }: { effect: GrantEffect; registry: CatalogRegistry }): SourceGrantEffect[] {
  const definition = effect.effect.kind === "credit_grant" ? registry.getWallet(effect.effect.wallet) : registry.getEntitlement(effect.effect.entitlement);
  const amount = effect.effect.kind === "feature" ? 1 : effect.effect.amount * effect.quantity;
  if (!Number.isSafeInteger(amount) || amount < 1 || ("unit" in definition && amount > definition.unit.maximum)
    || !Number.isSafeInteger(effect.startsAt) || effect.startsAt < 0
    || (effect.expiresAt !== null && (!Number.isSafeInteger(effect.expiresAt) || effect.expiresAt <= effect.startsAt))) {
    throw new ActionError("billing_invalid_grant", "amount_exceeds_unit");
  }
  const base = { effectId: effect.effect.id, packageRef: effect.packageRef,
    kind: effect.effect.kind === "credit_grant" ? "credit" as const : effect.effect.kind, definition: effectDefinition(effect.effect),
    unit: "unit" in definition ? definition.unit.id : "feature", amount,
    mode: "mode" in effect.effect ? effect.effect.mode : "add" as const, startsAt: effect.startsAt, expiresAt: effect.expiresAt };
  if (definition.kind !== "period_quota") {
    return [base];
  }
  if (!effect.quotaPeriod) {
    throw new ActionError("billing_invalid_grant", "quota_requires_end");
  }
  return [{ ...base, period: effect.quotaPeriod }];
}

export function selectManualGrant({ input, registry }: { input: GrantPackageInput; registry: CatalogRegistry }): GrantEffect[] {
  if (!input.actorId || !input.reason.trim() || !input.requestKey || !Number.isSafeInteger(input.startsAt)
    || (input.expiresAt !== null && (!Number.isSafeInteger(input.expiresAt) || input.expiresAt <= input.startsAt))) {
    throw new ActionError("billing_invalid_grant", "invalid_grant");
  }
  const sourceId = JSON.stringify([input.target.workspaceId, input.target.resource?.kind ?? null, input.target.resource?.id ?? null, input.requestKey]);
  return registry.getPackage(input.packageRef).effects.flatMap((effect): GrantEffect[] => {
    validateEffectTarget({ effect, registry, target: input.target });
    if (effect.kind === "credit_grant" && effect.expiry.kind === "grant_period_end" && input.expiresAt === null) {
      throw new ActionError("billing_invalid_grant", "grant_period_requires_end");
    }
    return expandQuotaEffect({ registry, grant: {
      key: JSON.stringify([sourceId, input.packageRef, effect.id]),
      target: input.target,
      packageRef: input.packageRef,
      effect,
      quantity: 1,
      startsAt: input.startsAt,
      anchor: input.startsAt,
      expiresAt: effectExpiry({ effect, start: input.startsAt, end: input.expiresAt }),
      periodEnd: input.expiresAt,
      sourceId,
      sourceKind: "admin",
      actorId: input.actorId,
      reason: input.reason,
    } });
  });
}

export function selectPaymentGrants({ purchase, fact, registry }: {
  purchase: Purchase;
  fact: PaymentFact;
  registry: CatalogRegistry;
}): GrantEffect[] {
  if (fact.status !== "paid") {
    return [];
  }
  const product = registry.getProduct(purchase.productRef);
  return product.packages.flatMap((packageRef) => registry.getPackage(packageRef).effects.flatMap((effect) =>
    selectPaidEffect({ purchase, fact, registry, packageRef, effect })));
}

function selectPaidEffect({ purchase, fact, registry, packageRef, effect }: {
  purchase: Purchase; fact: PaymentFact; registry: CatalogRegistry; packageRef: DefinitionRef; effect: PackageEffect;
}): GrantEffect[] {
  validateEffectTarget({ effect, registry, target: purchase.target });
  if (effect.kind === "credit_grant" && effect.eligibility !== "paid_coverage") {
    return [];
  }
  const periods = paidEffectPeriods({ effect, fact });
  return periods.filter((period) => purchase.cancelAt === null || period.start < purchase.cancelAt).flatMap((period) => {
    const once = effect.kind === "credit_grant" && effect.schedule.kind === "payment_once";
    const key = JSON.stringify([purchase.id, purchase.target, packageRef, effect.id, once ? "once" : [period.start, period.end]]);
    return expandQuotaEffect({ registry, grant: {
      key,
      target: purchase.target,
      packageRef,
      effect,
      quantity: purchase.quantity,
      startsAt: period.start,
      anchor: fact.anchor,
      expiresAt: effectExpiry({ effect, start: period.start, end: period.end }),
      periodEnd: period.end,
      sourceId: purchase.id,
      sourceKind: "purchase",
      actorId: `provider:${fact.accountId}`,
      reason: "confirmed_payment",
    } });
  });
}

function paidEffectPeriods({ effect, fact }: { effect: PackageEffect; fact: PaymentFact }) {
  // A renewal proves its own coverage, never payment for the original purchase-wide once occurrence.
  if (effect.kind === "credit_grant" && effect.schedule.kind === "payment_once" && fact.coverageStart !== fact.anchor) {
    return [];
  }
  if (effect.kind !== "credit_grant" || effect.schedule.kind !== "recurring") {
    return [{ start: fact.coverageStart, end: fact.coverageEnd }];
  }
  if (fact.coverageEnd === null) {
    throw new ActionError("billing_invalid_coverage", "recurring_coverage_requires_end");
  }
  return coveredCycles({ anchor: fact.anchor, coverageStart: fact.coverageStart, coverageEnd: fact.coverageEnd, interval: effect.schedule.interval });
}

function expandQuotaEffect({ registry, grant }: { registry: CatalogRegistry; grant: GrantEffect }): GrantEffect[] {
  if (grant.effect.kind !== "period_quota") {
    return [grant];
  }
  const definition = registry.getEntitlement(grant.effect.entitlement);
  if (definition.kind !== "period_quota" || grant.expiresAt === null) {
    throw new ActionError("billing_invalid_grant", "quota_requires_end");
  }
  return quotaWindows({ anchor: grant.anchor, startsAt: grant.startsAt, expiresAt: grant.expiresAt, period: definition.period }).map((window) => ({
    ...grant, key: JSON.stringify([grant.key, window.start, window.end]), startsAt: window.startsAt,
    expiresAt: window.expiresAt, quotaPeriod: { start: window.start, end: window.end },
  }));
}

function validateEffectTarget({ effect, registry, target }: { effect: PackageEffect; registry: CatalogRegistry; target: BillingTarget }): void {
  const definition = effect.kind === "credit_grant" ? registry.getWallet(effect.wallet) : registry.getEntitlement(effect.entitlement);
  assertDefinitionTarget({ target, scope: definition.scope });
}

export function assertDefinitionTarget({ target, scope }: { target: BillingTarget; scope: DefinitionScope }): void {
  if (!matchesDefinitionTarget({ target, scope })) {
    throw new ActionError("billing_invalid_grant", "target_scope_mismatch");
  }
}

export function matchesDefinitionTarget({ target, scope }: { target: BillingTarget; scope: DefinitionScope }): boolean {
  return Boolean(target.workspaceId) && (scope.kind === "workspace" ? !target.resource : target.resource?.kind === scope.resourceType);
}

function effectDefinition(effect: PackageEffect): DefinitionRef {
  return effect.kind === "credit_grant" ? effect.wallet : effect.entitlement;
}

function effectExpiry({ effect, start, end }: { effect: PackageEffect; start: number; end: number | null }): number | null {
  if (effect.kind !== "credit_grant") {
    return end;
  }
  switch (effect.expiry.kind) {
    case "never": return null;
    case "grant_period_end": return end;
    case "after_days": return start + effect.expiry.days * DAY_MS;
  }
}
