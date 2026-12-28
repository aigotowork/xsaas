/** @aiPurpose Keep explicitly supplied product catalogs independent across consumers in one process. */
import { expect, test } from "vitest";
import { createCatalogRegistry } from "../registry";
import { fixture, ref } from "./fixtures";

test("each registry uses its own definitions without selecting another application's catalog", () => {
  const firstDocument = fixture();
  const secondDocument = fixture();
  const originalProduct = firstDocument.products[0];
  const otherProductId = "independent-product";
  secondDocument.products[0] = { ...secondDocument.products[0], id: otherProductId, price: { ...originalProduct.price, amountMinor: 299 } };
  secondDocument.sales[0] = { ...secondDocument.sales[0], product: ref(otherProductId) };
  const first = createCatalogRegistry(firstDocument);
  const second = createCatalogRegistry(secondDocument);
  expect(first.getSale(firstDocument.sales[0].id).price.amountMinor).toBe(originalProduct.price.amountMinor);
  expect(second.getSale(secondDocument.sales[0].id).price.amountMinor).toBe(299);
  expect(() => first.getProduct(ref(otherProductId))).toThrow("catalog_unknown_definition");
  expect(() => second.getProduct(ref(originalProduct.id))).toThrow("catalog_unknown_definition");
  secondDocument.products[0].price.amountMinor = 399;
  expect(second.getProduct(ref(otherProductId)).price.amountMinor).toBe(299);
  expect(first.getProduct(ref(originalProduct.id)).price.amountMinor).toBe(originalProduct.price.amountMinor);
});
