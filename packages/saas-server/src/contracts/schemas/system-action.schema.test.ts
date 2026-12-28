import { expect, test } from "vitest";

import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { systemActionSchema } from "@xsaas/saas-server/contracts/schemas/system-action.schema.ts";

// A fork renames its collections, so the slug comes from the configuration, never from a literal.
const [collection] = collectionSlugs;

// A flat object dropped `collection` on an action that has no collection, so a caller could send a
// meaningless pair and read success. The variant makes that pair a rejected input instead.
test("a collection is accepted only by the two search actions", () => {
  expect(systemActionSchema.safeParse({ type: "rebuild-search-index" }).success).toBe(true);
  expect(systemActionSchema.safeParse({ type: "clear-search-cache", collection }).success).toBe(
    true,
  );
  expect(
    systemActionSchema.safeParse({ type: "purge-workers-cdn-cache", collection }).success,
  ).toBe(false);
  expect(
    systemActionSchema.safeParse({ type: "purge-edge-html-cache", collection }).success,
  ).toBe(false);
  expect(
    systemActionSchema.safeParse({ type: "purge-cloudflare-cdn-cache", collection }).success,
  ).toBe(false);
});

// The three edge purges clear independent stores, so each one is its own action type.
test("every edge purge is accepted without a collection", () => {
  expect(systemActionSchema.safeParse({ type: "purge-workers-cdn-cache" }).success).toBe(true);
  expect(systemActionSchema.safeParse({ type: "purge-edge-html-cache" }).success).toBe(true);
  expect(systemActionSchema.safeParse({ type: "purge-cloudflare-cdn-cache" }).success).toBe(true);
});

test("an unknown action type is rejected", () => {
  expect(systemActionSchema.safeParse({ type: "drop-everything" }).success).toBe(false);
});
