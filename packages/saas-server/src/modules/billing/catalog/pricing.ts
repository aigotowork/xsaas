import type { DefinitionRef, PricingStrategy, QuotedCharge, UsageQuote } from "./contracts.ts";
import type { CatalogRegistry } from "./registry.ts";

export function quoteUsage({ registry, meter: ref, usage }: { registry: CatalogRegistry; meter: DefinitionRef; usage: number }): UsageQuote {
  const meter = registry.getMeter(ref);
  assertIntegerBound({ amount: usage, maximum: meter.usageUnit.maximum });
  return {
    meter: { id: meter.id, revision: meter.revision },
    usage,
    usageUnit: meter.usageUnit.id,
    charges: meter.debits.map((debit): QuotedCharge => {
      if (debit.kind === "credit") {
        const wallet = registry.getWallet(debit.wallet);
        return { kind: debit.kind, definition: debit.wallet, unit: wallet.unit.id, amount: calculateMeterAmount({ strategy: debit.strategy, usage, maximum: wallet.unit.maximum }) };
      }
      const quota = registry.getEntitlement(debit.entitlement);
      if (quota.kind !== "period_quota") {
        throw new Error("catalog_meter_quota_mismatch");
      }
      return { kind: debit.kind, definition: debit.entitlement, unit: quota.unit.id, period: quota.period, amount: calculateMeterAmount({ strategy: debit.strategy, usage, maximum: quota.unit.maximum }) };
    }),
    requiredFeatures: meter.requiredFeatures,
  };
}

export function quoteProduct({ registry, product: ref, quantity = 1 }: { registry: CatalogRegistry; product: DefinitionRef; quantity?: number }): { amountMinor: number; currency: string; quantity: number } {
  const product = registry.getProduct(ref);
  assertIntegerBound({ amount: quantity, maximum: product.maximumQuantity, minimum: 1 });
  const total = BigInt(product.price.amountMinor) * BigInt(quantity);
  return { amountMinor: boundedBigInt({ amount: total, maximum: Number.MAX_SAFE_INTEGER }), currency: product.price.currency, quantity };
}

export function calculateMeterAmount({ strategy, usage, maximum }: { strategy: PricingStrategy; usage: number; maximum: number }): number {
  assertIntegerBound({ amount: usage, maximum: Number.MAX_SAFE_INTEGER });
  assertIntegerBound({ amount: strategy.amount, maximum: Number.MAX_SAFE_INTEGER });
  let units: bigint;
  switch (strategy.kind) {
    case "flat":
      units = usage === 0 ? 0n : 1n;
      break;
    case "per_unit":
      units = BigInt(usage);
      break;
    case "block":
      assertIntegerBound({ amount: strategy.size, maximum: Number.MAX_SAFE_INTEGER, minimum: 1 });
      units = (BigInt(usage) + BigInt(strategy.size) - 1n) / BigInt(strategy.size);
      break;
    default:
      throw new Error("catalog_unknown_pricing_strategy");
  }
  return boundedBigInt({ amount: units * BigInt(strategy.amount), maximum });
}

export function assertIntegerBound({ amount, maximum, minimum = 0 }: { amount: number; maximum: number; minimum?: number }): void {
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(maximum) || amount < minimum || amount > maximum) {
    throw new Error(`catalog_integer_out_of_bounds: ${amount}; expected ${minimum}..${maximum}`);
  }
}

export function boundedBigInt({ amount, maximum }: { amount: bigint; maximum: number }): number {
  if (amount < 0n || amount > BigInt(maximum)) {
    throw new Error(`catalog_amount_exceeds_unit: ${amount}; maximum ${maximum}`);
  }
  return Number(amount);
}
