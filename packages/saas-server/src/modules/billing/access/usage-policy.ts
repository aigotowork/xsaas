/** @aiPurpose Derive debit windows from trusted balances and preserve admitted terms at settlement. */
import type { DefinitionRef, UsageQuote } from "../catalog/contracts";
import { sameRef } from "../commerce/bindings";
import type { EffectiveEntitlement } from "../entitlements/contracts";
import type { BalanceCharge, BalanceSummary } from "../ledger/contracts";

type ChargeDecision = { ok: true; value: BalanceCharge[] } | { ok: false; code: "quota_period_unavailable" | "quota_period_ambiguous" };

/** @aiPurpose Require every exact feature revision before fresh usage admission. @aiUsage Effective merged entitlements preserve their contributing definitions. */
export function hasRequiredFeatures({ required, entitlements }: {
  required: readonly DefinitionRef[]; entitlements: readonly EffectiveEntitlement[];
}): boolean {
  return required.every((ref) => entitlements.some((item) => item.kind === "feature" && item.amount > 0
    && item.definitions.some((definition) => sameRef({ first: definition, second: ref }))));
}

/** @aiPurpose Preserve a purchased rate over a registered default without guessing between active contracts. @aiUsage Product rates are exact active native refs; registered is a trusted server default for standalone grants. */
export function selectMeterAuthority({ meter, registered, selected }: {
  meter: DefinitionRef; registered: readonly DefinitionRef[]; selected: readonly DefinitionRef[];
}): { allowed: true } | { allowed: false; code: "meter_unavailable" | "meter_ambiguous" } {
  const contracted = selected.filter((ref) => ref.id === meter.id);
  const allowed = contracted.length > 0 ? contracted : registered.filter((ref) => ref.id === meter.id);
  if (allowed.length > 1) {
    return { allowed: false, code: "meter_ambiguous" };
  }
  return allowed[0]?.revision === meter.revision ? { allowed: true } : { allowed: false, code: "meter_unavailable" };
}

/** @aiPurpose Pin concrete quota periods without accepting a caller-selected window. @aiUsage Admission reads trusted balances; settlement passes original charges to preserve their periods. */
export function selectUsageCharges({ quote, balances, pinned, now }: {
  quote: UsageQuote;
  balances: readonly BalanceSummary[];
  pinned?: readonly BalanceCharge[];
  now: number;
}): ChargeDecision {
  const charges: BalanceCharge[] = [];
  for (const charge of quote.charges) {
    if (charge.kind === "credit") {
      charges.push(charge);
      continue;
    }
    const matches = (pinned ?? balances).filter((balance) => balance.kind === "period_quota"
      && balance.definition.id === charge.definition.id && balance.definition.revision === charge.definition.revision
      && balance.unit === charge.unit && balance.period
      && (pinned !== undefined || (balance.period.start <= now && now < balance.period.end)));
    const period = matches[0]?.period;
    if (matches.length !== 1 || !period) {
      return { ok: false, code: matches.length > 1 ? "quota_period_ambiguous" : "quota_period_unavailable" };
    }
    charges.push({ kind: "period_quota", definition: charge.definition, unit: charge.unit, amount: charge.amount, period });
  }
  return { ok: true, value: charges };
}
