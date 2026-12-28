/** @aiPurpose Select native spans through a bounded, searchable chronological tree and precise timeline. */
import { useMemo, useState } from "react";
import type { ScenarioInvocation, ScenarioSpan } from "../scenario-contracts";
import type { ViewerMessages } from "./messages";
import { Metric } from "./metric";
import { invocationPlotExtent, orderSpanTree } from "./span-presentation";

const SPANS_PER_PAGE = 100;
const TIMELINE_WIDTH = 1000;
const TIMELINE_HEIGHT = 16;
const MAX_VISIBLE_DEPTH = 8;

/** @aiPurpose Inspect invocation-relative native evidence with explicit unknown timing. @aiUsage Key by invocation ID; the viewer never aligns these independent roots across requests. */
export function SpanWaterfall({ invocation, messages: m }: InvocationProps) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = useMemo(() => orderSpanTree(invocation.spans), [invocation.spans]);
  const extent = useMemo(() => invocationPlotExtent(invocation), [invocation]);
  const normalized = query.trim().toLowerCase();
  const filtered = rows.filter(({ span }) => `${span.id} ${span.name} ${span.operationId ?? ""} ${span.resource}`.toLowerCase().includes(normalized));
  const pageCount = Math.max(1, Math.ceil(filtered.length / SPANS_PER_PAGE));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * SPANS_PER_PAGE, (currentPage + 1) * SPANS_PER_PAGE);
  const selected = filtered.find(({ span }) => span.id === selectedId)?.span ?? null;

  return <section className="span-evidence" aria-labelledby="spans-heading">
    <div className="section-heading"><h3 id="spans-heading">{m.spans} · {filtered.length} / {rows.length}</h3><label>{m.searchSpans}<input type="search" value={query} placeholder={m.spanSearchPlaceholder} onChange={(event) => { setQuery(event.currentTarget.value); setPage(0); }} /></label></div>
    <p className="measurement-note">{m.nativeCoordinates}</p>
    <div className="timeline-legend"><span className="handler-key">{m.handler}: <Metric value={invocation.handlerResponseMs} unit="ms" messages={m} /></span><span className="stream-key">{m.stream}: <Metric value={invocation.streamCompleteMs} unit="ms" messages={m} /></span></div>
    {visible.length === 0 ? <p className="empty-evidence">{rows.length === 0 ? m.noSpans : m.noSpanMatches}</p> : <div className="table-scroll" tabIndex={0} role="region" aria-label={m.spans}><table className="span-table"><caption className="visually-hidden">{m.spans}</caption><thead><tr><th scope="col">{m.span}</th><th scope="col">{m.resource}</th><th scope="col">{m.start}</th><th scope="col">{m.duration}</th><th scope="col">{m.waterfall}<span className="timeline-axis">0 ms → <Metric value={extent} unit="ms" messages={m} /></span></th></tr></thead><tbody>{visible.map(({ span, depth }) => <tr className="evidence-row" key={span.id} data-selected={span.id === selectedId}><th scope="row"><button type="button" className="evidence-select" aria-pressed={span.id === selectedId} onClick={() => setSelectedId(span.id)}><span aria-hidden="true" className="span-depth">{"│ ".repeat(Math.min(depth, MAX_VISIBLE_DEPTH))}{depth > 0 ? "└ " : ""}</span><strong>{span.name}</strong><span className="row-meta"><code>{span.id}</code>{span.operationId && <> · <code>{span.operationId}</code></>}</span></button></th><td>{span.resource}</td><td><Metric value={span.startMs} unit="ms" messages={m} /></td><td><Metric value={span.durationMs} unit="ms" messages={m} /></td><td><SpanTimeline span={span} invocation={invocation} extent={extent} messages={m} /></td></tr>)}</tbody></table></div>}
    {pageCount > 1 && <div className="span-pagination"><button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 0}>{m.previous}</button><span>{m.page} {currentPage + 1} {m.of} {pageCount} · {visible.length} {m.shown}</span><button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage + 1 >= pageCount}>{m.next}</button></div>}
    {selected && <SpanDetails span={selected} messages={m} />}
  </section>;
}

function SpanTimeline({ span, invocation, extent, messages: m }: TimelineProps) {
  if (span.startMs === null || span.durationMs === null || extent === null) {
    return <span>{m.unknown}</span>;
  }
  const scale = extent > 0 ? TIMELINE_WIDTH / extent : 0;
  const x = span.startMs * scale;
  const width = span.durationMs * scale;
  return <svg className="span-timeline" viewBox={`0 0 ${TIMELINE_WIDTH} ${TIMELINE_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
    <rect className="timeline-track" x={0} y={0} width={TIMELINE_WIDTH} height={TIMELINE_HEIGHT} />
    <rect className="timeline-span" data-resource={span.resource} x={x} y={0} width={width} height={TIMELINE_HEIGHT} />
    {span.durationMs === 0 && <line className="timeline-zero" x1={x} x2={x} y1={0} y2={TIMELINE_HEIGHT} />}
    {invocation.handlerResponseMs !== null && <line className="timeline-handler" x1={invocation.handlerResponseMs * scale} x2={invocation.handlerResponseMs * scale} y1={0} y2={TIMELINE_HEIGHT} />}
    {invocation.streamCompleteMs !== null && <line className="timeline-stream" x1={invocation.streamCompleteMs * scale} x2={invocation.streamCompleteMs * scale} y1={0} y2={TIMELINE_HEIGHT} />}
  </svg>;
}

function SpanDetails({ span, messages: m }: SpanDetailsProps) {
  return <section className="selected-span" aria-labelledby="span-details-heading"><h4 id="span-details-heading">{m.spanDetails} · {span.name}</h4><dl className="inline-metrics">
    <div><dt>ID</dt><dd><code>{span.id}</code></dd></div>
    <div><dt>{m.parent}</dt><dd><code>{span.parentId ?? m.none}</code></dd></div>
    <div><dt>{m.operation}</dt><dd><code>{span.operationId ?? m.none}</code></dd></div>
    <div><dt>{m.resource}</dt><dd>{span.resource}</dd></div>
    <div><dt>{m.start}</dt><dd><Metric value={span.startMs} unit="ms" messages={m} /></dd></div>
    <div><dt>{m.duration}</dt><dd><Metric value={span.durationMs} unit="ms" messages={m} /></dd></div>
    <div><dt>{m.sqlSum}</dt><dd><Metric value={span.metrics.sqlMs} unit="ms" messages={m} /></dd></div>
    <div><dt>{m.batchStatements}</dt><dd><Metric value={span.metrics.batchStatements} messages={m} /></dd></div>
    <div><dt>{m.rowsRead}</dt><dd><Metric value={span.metrics.rowsRead} messages={m} /></dd></div>
    <div><dt>{m.rowsWritten}</dt><dd><Metric value={span.metrics.rowsWritten} messages={m} /></dd></div>
  </dl></section>;
}

interface InvocationProps { invocation: ScenarioInvocation; messages: ViewerMessages }
interface TimelineProps extends InvocationProps { span: ScenarioSpan; extent: number | null }
interface SpanDetailsProps { span: ScenarioSpan; messages: ViewerMessages }
