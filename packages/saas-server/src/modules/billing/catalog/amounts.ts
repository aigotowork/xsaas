import type { GrantAmount } from "./contracts.ts";
import { assertIntegerBound, boundedBigInt } from "./pricing.ts";

export function combineGrantAmounts({ effects, maximum = Number.MAX_SAFE_INTEGER }: { effects: readonly GrantAmount[]; maximum?: number }): number {
  let base = 0n;
  let added = 0n;
  for (const effect of effects) {
    assertIntegerBound({ amount: effect.amount, maximum });
    if (effect.mode !== "base" && effect.mode !== "add") {
      throw new Error("catalog_unknown_combination_mode");
    }
    const amount = BigInt(effect.amount);
    if (effect.mode === "add") {
      added += amount;
    } else {
      base = base > amount ? base : amount;
    }
  }
  return boundedBigInt({ amount: base + added, maximum });
}
