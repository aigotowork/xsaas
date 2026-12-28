/** @aiPurpose Derive tree order and plot coordinates from native spans without altering resource counts. */
import type { ScenarioInvocation, ScenarioSpan } from "../scenario-contracts";

/** @aiPurpose Order native evidence as a chronological forest, retaining orphaned or cyclic evidence. @aiUsage Render returned depth as presentation only; IDs and measurements remain the native values. */
export function orderSpanTree(spans: ScenarioSpan[]): SpanRow[] {
  const { children, roots } = indexSpanTree(spans);
  const ordered = [...spans].sort(compareSpanStart);
  const seen = new Set<string>();
  const rows: SpanRow[] = [];
  for (const root of [...roots, ...ordered]) {
    appendSpanBranch({ root, children, seen, rows });
  }
  return rows;
}

function indexSpanTree(spans: ScenarioSpan[]) {
  const ids = new Set(spans.map((span) => span.id));
  const children = new Map<string, ScenarioSpan[]>();
  const roots: ScenarioSpan[] = [];
  for (const span of spans) {
    if (span.parentId === null || !ids.has(span.parentId)) {
      roots.push(span);
    } else {
      const siblings = children.get(span.parentId) ?? [];
      siblings.push(span);
      children.set(span.parentId, siblings);
    }
  }
  roots.sort(compareSpanStart);
  for (const siblings of children.values()) {
    siblings.sort(compareSpanStart);
  }
  return { children, roots };
}

function appendSpanBranch({ root, children, seen, rows }: SpanTraversal) {
  const stack: SpanRow[] = [{ span: root, depth: 0 }];
  while (stack.length > 0) {
    const row = stack.pop();
    if (!row || seen.has(row.span.id)) {
      continue;
    }
    seen.add(row.span.id);
    rows.push(row);
    const descendants = children.get(row.span.id) ?? [];
    for (const span of descendants.toReversed()) {
      stack.push({ span, depth: row.depth + 1 });
    }
  }
}

function compareSpanStart(left: ScenarioSpan, right: ScenarioSpan) {
  return (left.startMs ?? Infinity) - (right.startMs ?? Infinity) || left.id.localeCompare(right.id);
}

/** @aiPurpose Include background and stream evidence in the displayed native time range. @aiUsage This is a plot extent, never request elapsed time or a resource total. */
export function invocationPlotExtent(invocation: ScenarioInvocation): number | null {
  const endpoints = [invocation.durationMs, invocation.handlerResponseMs, invocation.streamCompleteMs];
  for (const span of invocation.spans) {
    if (span.startMs !== null) {
      endpoints.push(span.startMs + (span.durationMs ?? 0));
    }
  }
  const finite = endpoints.filter((value): value is number => value !== null);
  let maximum: number | null = null;
  for (const endpoint of finite) {
    maximum = maximum === null ? endpoint : Math.max(maximum, endpoint);
  }
  return maximum;
}

interface SpanRow { span: ScenarioSpan; depth: number }
interface SpanTraversal { root: ScenarioSpan; children: Map<string, ScenarioSpan[]>; seen: Set<string>; rows: SpanRow[] }
