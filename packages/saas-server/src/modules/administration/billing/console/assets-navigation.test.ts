/** @aiPurpose Pin exact operation scope, UTC filters, cursor and safe investigation return paths. */
import { expect, test } from "vitest";
import { operationDetailHref, operationReturnHref, operationsHref, parseOperationQuery } from "./assets-navigation";

test("operation URL round trips exact resource, filters and its current cursor", () => {
  const input = parseOperationQuery({ scope: "target", workspaceId: "space-1", resourceKind: "project", resourceId: "a&1",
    meterId: "work", meterRevision: "2", state: "started", correlationId: "trace", businessOperation: "render",
    from: "2026-01-01T09:30", until: "2026-01-02T00:00", timeField: "updatedAt", cursor: "opaque-cursor" });
  expect(input.time?.from).toBe(Date.UTC(2026, 0, 1, 9, 30));
  const href = operationsHref({ input });
  expect(parseOperationQuery(Object.fromEntries(new URL(href, "https://console.invalid").searchParams))).toEqual(input);
  expect(new URL(operationDetailHref({ operationId: "op/1", returnTo: href }), "https://console.invalid").searchParams.get("back")).toBe(href);
  expect(operationsHref({ input, cursor: null })).not.toContain("cursor=");
});

test("workspace-only and including-resource scopes remain distinct", () => {
  const exactRoot = parseOperationQuery({ scope: "target", workspaceId: "space", state: "started", timeField: "updatedAt", cursor: "bound-native-cursor" });
  expect(exactRoot.scope).toEqual({ kind: "target", target: { workspaceId: "space" } });
  expect(parseOperationQuery(Object.fromEntries(new URL(operationsHref({ input: exactRoot }), "https://console.invalid").searchParams))).toEqual(exactRoot);
  expect(parseOperationQuery({ scope: "workspace", workspaceId: "space" }).scope).toEqual({ kind: "workspace", workspaceId: "space", includeResources: false });
  expect(parseOperationQuery({ scope: "resources", workspaceId: "space" }).scope).toEqual({ kind: "workspace", workspaceId: "space", includeResources: true });
  expect(() => parseOperationQuery({ scope: "target", workspaceId: "space", resourceKind: "project" })).toThrow();
  expect(() => parseOperationQuery({ scope: "invented" })).toThrow();
  expect(() => parseOperationQuery({ scope: ["workspace", "platform"] })).toThrow();
  expect(() => parseOperationQuery({ meterRevision: "2" })).toThrow();
  expect(() => parseOperationQuery({ from: "2026-01-01" })).toThrow();
  expect(() => parseOperationQuery({ from: "2026-01-01", until: "2027-01-01" })).toThrow();
});

test("review and queue return paths survive while external return paths are refused", () => {
  const path = "/admin/billing/reviews/operation/op-1?returnTo=%2Fadmin%2Fbilling%3Fkind%3Dusage_reconciliation";
  expect(operationReturnHref(path)).toBe(path);
  for (const value of ["https://evil.invalid/admin/billing", "//evil.invalid/admin/billing", "/admin/billing/../users", "/admin/billing\\evil", "javascript:alert(1)"]) {
    expect(operationReturnHref(value)).toBe("/admin/billing/operations");
  }
});

test("operation scope preserves branch-specific ignored values and array refusal order", () => {
  expect(parseOperationQuery({ scope: "platform", workspaceId: ["ignored", "unused"] }).scope).toEqual({ kind: "platform" });
  expect(() => parseOperationQuery({ scope: "platform", resourceKind: ["project"] })).toThrow("invalid_billing_filter");
  expect(() => parseOperationQuery({ scope: "invented", workspaceId: ["space"] })).toThrow("invalid_billing_filter");
  expect(() => parseOperationQuery({ scope: "invented", workspaceId: "space" })).toThrow("invalid_billing_scope");
});
