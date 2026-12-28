import { describe, expect, it } from "vitest";
import { parseHistorySearch } from "./history-query";

describe("billing URL identity", () => {
  it("normalizes native date inputs and retains every independent cursor with its target", () => {
    const search = new URLSearchParams({ workspaceId: "wrong", resourceKind: "project", resourceId: "project-id", from: "2026-01-01", until: "2026-02-01", cursor: "usage", eventCursor: "events", purchaseCursor: "purchases", fulfillmentCursor: "grants" });
    const parsed = parseHistorySearch({ search, workspaceId: "authorized" });
    expect(parsed?.target).toEqual({ workspaceId: "authorized", resource: { kind: "project", id: "project-id" } });
    expect(parsed?.filters).toMatchObject({ from: "2026-01-01T00:00:00.000Z", until: "2026-02-01T00:00:00.000Z", cursor: "usage" });
    expect(parsed?.cursors).toEqual({ workspaceId: "authorized", eventCursor: "events", purchaseCursor: "purchases", fulfillmentCursor: "grants" });
  });

  it("accepts unselected GET form fields as absent filters", () => {
    const search = new URLSearchParams({ state: "", resourceKind: "", resourceId: "", from: "", until: "" });
    expect(parseHistorySearch({ search, workspaceId: "authorized" })?.target).toEqual({ workspaceId: "authorized" });
  });

  it.each([
    { resourceKind: "project" }, { resourceId: "id" },
    { from: "2026-02-01", until: "2026-01-01" },
    { from: "2026-01-01", until: "2026-01-01" },
    { from: "invalid" }, { state: "invented" },
    { cursor: "x".repeat(4097) }, { eventCursor: "x".repeat(4097) },
  ])("rejects filters outside the canonical schema: %o", (fields) => {
    expect(parseHistorySearch({ search: new URLSearchParams(Object.entries(fields)), workspaceId: "authorized" })).toBeNull();
  });
});
