/** @aiPurpose Preserve explicit scope and query identity while rejecting malformed URL filters. */
import { expect, test } from "vitest";
import { parseWorkbenchAuditQuery, parseWorkbenchQuery, parseWorkbenchReviewQuery, workbenchHref } from "./workbench-query";

const NOW = Date.UTC(2026, 10, 1);

test("exact workspace target and workspace including resources remain distinct", () => {
  expect(
    parseWorkbenchQuery({
      query: { scope: "target", workspaceId: "workspace" },
      now: NOW,
    }).scope,
  ).toEqual({ kind: "target", target: { workspaceId: "workspace" } });
  expect(
    parseWorkbenchQuery({
      query: {
        scope: "workspace",
        workspaceId: "workspace",
        includeResources: "true",
      },
      now: NOW,
    }).scope,
  ).toEqual({
    kind: "workspace",
    workspaceId: "workspace",
    includeResources: true,
  });
  expect(() =>
    parseWorkbenchQuery({ query: { scope: "unknown" }, now: NOW }),
  ).toThrow();
  expect(() =>
    parseWorkbenchQuery({
      query: {
        scope: "target",
        workspaceId: "workspace",
        resourceKind: "project",
      },
      now: NOW,
    }),
  ).toThrow();
});

test("audit and review filters validate before reads, with explicit UTC semantics", () => {
  const audit = parseWorkbenchAuditQuery({
    query: {
      timeField: "occurred",
      from: "2026-10-30T00:00",
      until: "2026-11-01T00:00",
      objectKind: "operation",
      objectId: "op",
    },
    now: NOW,
  });
  expect(audit.time).toEqual({ from: Date.UTC(2026, 9, 30), until: NOW });
  expect(audit.object).toEqual({ kind: "operation", id: "op" });
  expect(() =>
    parseWorkbenchReviewQuery({
      query: { decision: "pretend_refund" },
      now: NOW,
    }),
  ).toThrow();
  expect(() =>
    parseWorkbenchQuery({
      query: { category: ["usage_stale", "payment_review"] },
      now: NOW,
    }),
  ).toThrow();
  expect(() =>
    parseWorkbenchQuery({
      query: { observedAt: String(Number.MAX_SAFE_INTEGER) },
      now: NOW,
    }),
  ).toThrow();
});

test("paging preserves filters, observation instant and a restricted caller's return context", () => {
  const href = workbenchHref({
    query: {
      category: "payment_review",
      observedAt: String(NOW),
      cursor: "old",
      returnTo: "/admin/billing/audit?actorId=staff",
    },
    changes: { cursor: "new" },
  });
  const url = new URL(href, "https://console.invalid");
  expect(url.searchParams.get("category")).toBe("payment_review");
  expect(url.searchParams.get("cursor")).toBe("new");
  expect(url.searchParams.get("observedAt")).toBe(String(NOW));
  expect(url.searchParams.get("returnTo")).toBe(
    "/admin/billing/audit?actorId=staff",
  );
});
