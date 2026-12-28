import { expect, test } from "vitest";
import { adminCustomerApiKeyQuerySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { customerKeyPath } from "./query";

test("keeps customer context through filtering, pagination and audit deep links", () => {
  const query = adminCustomerApiKeyQuerySchema.parse({ userId: "user/a", teamId: "team?x", query: "hint & owner", page: 3 });
  const path = customerKeyPath({ query, changes: { keyId: "akey_1", auditPage: 2 } });
  const restored = adminCustomerApiKeyQuerySchema.parse(Object.fromEntries(new URL(path, "https://example.test").searchParams));
  expect(restored).toEqual({ ...query, keyId: "akey_1", auditPage: 2 });
  const closed = customerKeyPath({ query: restored, changes: { keyId: undefined, auditPage: 1 } });
  expect(new URL(closed, "https://example.test").searchParams.has("keyId")).toBe(false);
});

test("refuses a status from the other view instead of silently changing the query", () => {
  expect(() => customerKeyPath({ query: adminCustomerApiKeyQuerySchema.parse({}), changes: { status: "revoked" } })).toThrow();
});
