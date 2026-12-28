/** @aiPurpose Pin native time and ancestry presentation for overlapping, incomplete and cyclic evidence. */
import { describe, expect, it } from "vitest";
import type { ScenarioInvocation, ScenarioSpan } from "../scenario-contracts";
import { invocationPlotExtent, orderSpanTree } from "./span-presentation";

describe("native span presentation", () => {
  it("retains parent order while sorting overlapping siblings chronologically", () => {
    const spans = [span({ id: "span-3", parentId: "span-1", startMs: 50 }), span({ id: "span-2", parentId: "span-1", startMs: 10 }), span({ id: "span-1", startMs: 0 })];
    expect(orderSpanTree(spans).map((row) => [row.span.id, row.depth])).toEqual([["span-1", 0], ["span-2", 1], ["span-3", 1]]);
  });

  it("terminates on cycles and retains every native span once", () => {
    const spans = [span({ id: "span-1", parentId: "span-2" }), span({ id: "span-2", parentId: "span-1" }), span({ id: "span-3", parentId: "span-9" })];
    const ids = orderSpanTree(spans).map((row) => row.span.id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids)).toEqual(new Set(spans.map((item) => item.id)));
  });

  it("uses the furthest endpoint rather than summing overlapping or deferred spans", () => {
    const invocation = emptyInvocation();
    invocation.durationMs = 100;
    invocation.handlerResponseMs = 80;
    invocation.streamCompleteMs = 120;
    invocation.spans = [span({ id: "span-1", startMs: 0, durationMs: 100 }), span({ id: "span-2", startMs: 70, durationMs: 100 })];
    expect(invocationPlotExtent(invocation)).toBe(170);
    expect(invocation.handlerResponseMs).toBe(80);
    expect(invocation.streamCompleteMs).toBe(120);
  });

  it("keeps a missing extent distinct from a measured zero", () => {
    const invocation = emptyInvocation();
    expect(invocationPlotExtent(invocation)).toBeNull();
    invocation.durationMs = 0;
    expect(invocationPlotExtent(invocation)).toBe(0);
  });
});

function span({ id, parentId = null, startMs = null, durationMs = null }: { id: string; parentId?: string | null; startMs?: number | null; durationMs?: number | null }): ScenarioSpan {
  return { id, parentId, name: "native", operationId: null, startMs, durationMs, resource: "other", metrics: { sqlMs: null, batchStatements: null, rowsRead: null, rowsWritten: null } };
}

function emptyInvocation(): ScenarioInvocation {
  return { id: "invocation-1", durationMs: null, cpuMs: null, wallMs: null, handlerResponseMs: null, streamCompleteMs: null, executionColos: [], ingressColos: [], coverage: { status: "insufficient", complete: false, reasons: [] }, spans: [], resources: null };
}
