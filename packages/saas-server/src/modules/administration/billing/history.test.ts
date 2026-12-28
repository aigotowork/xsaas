/** @aiPurpose Verify history links retain exact tenant/resource/filter scope and UTC boundaries. */
import { expect, test } from "vitest";
import { billingGrantSchema, billingHistorySchema } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { billingHistoryHref, billingRecordHref, parseBillingHistoryQuery } from "./history";

test("paging round-trips the exact scope and UTC date bounds", () => {
  const input = parseBillingHistoryQuery({
    view: "events",
    resourceKind: "asset",
    resourceId: "asset-1",
    type: "usage.committed",
    from: "2026-01-01T09:30",
    until: "2026-01-02T00:00",
  });
  expect(input.from).toBe(Date.UTC(2026, 0, 1, 9, 30));
  const url = new URL(
    billingHistoryHref({
      workspaceId: "space-1",
      input,
      changes: { cursor: "receipt-cursor" },
    }),
    "https://example.invalid",
  );
  const roundTrip = parseBillingHistoryQuery(
    Object.fromEntries(url.searchParams),
  );
  expect(roundTrip).toEqual({ ...input, cursor: "receipt-cursor" });
  expect(url.pathname).toBe("/admin/billing/workspaces/space-1");
});

test("refuses partial resource scope and unbounded filter input instead of falling back to workspace", () => {
  expect(
    billingHistorySchema.safeParse({ resourceKind: "asset" }).success,
  ).toBe(false);
  expect(
    billingHistorySchema.safeParse({ resourceId: "asset-1" }).success,
  ).toBe(false);
  expect(
    billingHistorySchema.safeParse({ cursor: "x".repeat(1025) }).success,
  ).toBe(false);
  expect(() => parseBillingHistoryQuery({ from: "invalid-date" })).toThrow();
});

test("record links preserve resource identity and escape opaque record ids", () => {
  const url = new URL(
    billingRecordHref({
      workspaceId: "space-1",
      kind: "operations",
      id: "op/1",
      resource: { kind: "asset", id: "a&1" },
    }),
    "https://example.invalid",
  );
  expect(url.pathname).toContain("op%2F1");
  expect(url.searchParams.get("resourceId")).toBe("a&1");
});

test("grant inputs reject reversed windows and whitespace-only reasons", () => {
  const input = {
    target: { workspaceId: "space-1" },
    packageRef: { id: "bonus", revision: 1 },
    startsAt: 100,
    expiresAt: 99,
    reason: "support correction",
    requestKey: "request-1",
  };
  expect(billingGrantSchema.safeParse(input).success).toBe(false);
  expect(
    billingGrantSchema.safeParse({
      ...input,
      expiresAt: null,
      reason: "   ",
    }).success,
  ).toBe(false);
  expect(
    billingGrantSchema.parse({
      ...input,
      expiresAt: 200,
      actorId: "forged",
    }),
  ).not.toHaveProperty("actorId");
});
