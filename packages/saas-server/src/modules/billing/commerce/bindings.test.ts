import { expect, test } from "vitest";
import { assertHistoricalBindings, findBindingByPrice, getProductReadiness, validateBindings } from "./bindings";
import type { PaymentBinding } from "./contracts";
import type { ProductDefinition } from "../catalog/contracts";

const product: ProductDefinition = { id: "product", revision: 1, name: "Product", kind: "one_time", price: { amountMinor: 500, currency: "usd" }, packages: [], meters: [], maximumQuantity: 1 };
const binding: PaymentBinding = { provider: "stripe", accountId: "acct_first", mode: "test", productRef: { id: product.id, revision: product.revision }, productId: "prod_first", priceId: "price_first", verifiedPrice: product.price };

test("historical mappings cannot be removed or reinterpreted by a hand edit", () => {
  expect(() => assertHistoricalBindings({ previous: [binding], next: [] })).toThrow("historical_binding_changed");
  expect(() => assertHistoricalBindings({ previous: [binding], next: [{ ...binding, productRef: { ...binding.productRef, revision: 2 } }] })).toThrow("historical_binding_changed");
  expect(() => assertHistoricalBindings({ previous: [binding], next: [{ ...binding, productId: "prod_other" }] })).toThrow("historical_binding_changed");
  expect(() => assertHistoricalBindings({ previous: [binding], next: [{ ...binding, verifiedPrice: { ...product.price, amountMinor: 900 } }] })).toThrow("historical_binding_changed");
});

test("same external Price ID in another account or mode retains a distinct immutable mapping", () => {
  const second: PaymentBinding = { ...binding, accountId: "acct_second" };
  const live: PaymentBinding = { ...binding, mode: "live" };
  const bindings = [binding, second, live];
  expect(() => assertHistoricalBindings({ previous: [binding], next: bindings })).not.toThrow();
  expect(findBindingByPrice({ bindings, scope: second, priceId: binding.priceId })).toEqual(second);
  expect(findBindingByPrice({ bindings, scope: live, priceId: binding.priceId })).toEqual(live);
  expect(() => validateBindings([...bindings, binding])).toThrow("binding_conflict");
});

test("missing and conflicting verified terms block new checkout readiness", () => {
  expect(getProductReadiness({ bindings: [], scope: binding, product })).toEqual({ status: "unbound", code: "binding_missing" });
  expect(getProductReadiness({ bindings: [binding], scope: binding, product })).toEqual({ status: "ready", binding });
  expect(getProductReadiness({ bindings: [{ ...binding, verifiedPrice: { ...product.price, amountMinor: 400 } }], scope: binding, product })).toEqual({ status: "blocked", code: "price_mismatch" });
});
