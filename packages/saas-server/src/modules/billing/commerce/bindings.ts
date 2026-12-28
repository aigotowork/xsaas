import { ActionError } from "../../../contracts/action-error.ts";
import { equalJson } from "../catalog/registry.ts";
import type { DefinitionRef, ProductDefinition } from "../catalog/contracts";
import type { PaymentBinding, ProductReadiness, ProviderScope } from "./contracts";

export function validateBindings(bindings: readonly PaymentBinding[]): void {
  const prices = new Set<string>();
  const products = new Set<string>();
  for (const binding of bindings) {
    const scope = scopeKey(binding);
    const price = JSON.stringify([scope, binding.priceId]);
    const product = JSON.stringify([scope, binding.productRef.id, binding.productRef.revision]);
    if (!binding.accountId || !binding.priceId || !binding.productId || !binding.productRef.id
      || !Number.isSafeInteger(binding.productRef.revision) || binding.productRef.revision < 1
      || !Number.isSafeInteger(binding.verifiedPrice.amountMinor) || binding.verifiedPrice.amountMinor < 0
      || !/^[a-z]{3}$/.test(binding.verifiedPrice.currency)
      || !["test", "live"].includes(binding.mode) || binding.provider !== "stripe"
      || prices.has(price) || products.has(product)) {
      throw new ActionError("billing_binding_conflict", "binding_conflict");
    }
    prices.add(price);
    products.add(product);
  }
}

export function assertHistoricalBindings({ previous, next }: {
  previous: readonly PaymentBinding[];
  next: readonly PaymentBinding[];
}): void {
  validateBindings(next);
  for (const binding of previous) {
    const found = findBindingByPrice({ bindings: next, scope: binding, priceId: binding.priceId });
    if (!found || !equalJson({ left: found, right: binding })) {
      throw new ActionError("billing_binding_conflict", "historical_binding_changed");
    }
  }
}

export function findBindingByPrice({ bindings, scope, priceId }: {
  bindings: readonly PaymentBinding[];
  scope: ProviderScope;
  priceId: string;
}): PaymentBinding | null {
  validateBindings(bindings);
  return bindings.find((binding) => scopeKey(binding) === scopeKey(scope) && binding.priceId === priceId) ?? null;
}

export function getProductReadiness({ bindings, scope, product }: {
  bindings: readonly PaymentBinding[];
  scope: ProviderScope;
  product: ProductDefinition;
}): ProductReadiness {
  validateBindings(bindings);
  const binding = bindings.find((item) => scopeKey(item) === scopeKey(scope) && sameRef({ first: item.productRef, second: product }));
  if (!binding) {
    return { status: "unbound", code: "binding_missing" };
  }
  const price = binding.verifiedPrice;
  if (price.amountMinor !== product.price.amountMinor || price.currency !== product.price.currency || price.interval !== product.price.interval) {
    return { status: "blocked", code: "price_mismatch" };
  }
  return { status: "ready", binding };
}

export function sameRef({ first, second }: { first: DefinitionRef; second: DefinitionRef }): boolean {
  return first.id === second.id && first.revision === second.revision;
}

function scopeKey(scope: ProviderScope): string {
  return JSON.stringify([scope.provider, scope.accountId, scope.mode]);
}
