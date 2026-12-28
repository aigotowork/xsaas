/** @aiPurpose Keep browser request facts and independently rooted native evidence together. */
import { useState } from "react";
import type { ScenarioInvocation, ScenarioReport, ScenarioRequest } from "../scenario-contracts";
import { Metric } from "./metric";
import type { ViewerMessages } from "./messages";
import { SpanWaterfall } from "./span-waterfall";

/** @aiPurpose Inspect linked native evidence without attributing ambiguous candidates. @aiUsage Key by request ID to reset invocation and span selection when the request changes. */
export function RequestDetails({ request, report, messages: m }: RequestDetailsProps) {
  const invocations = report.invocations.filter((invocation) => request.link.invocationIds.includes(invocation.id));
  const [invocationId, setInvocationId] = useState<string | null>(null);
  const selected = invocations.find((invocation) => invocation.id === invocationId) ?? invocations[0];
  return <section className="request-details" aria-labelledby="request-details-heading">
    <div className="section-heading"><h2 id="request-details-heading">{m.requestDetails} · {request.method} {request.routeLabel}</h2><a href="#requests-heading">{m.backToRequests}</a></div>
    <dl className="inline-metrics">
      <div><dt>{m.request}</dt><dd><code>{request.id}</code></dd></div>
      <div><dt>{m.trace}</dt><dd className="link-status" data-status={request.link.status}>{request.link.status}</dd></div>
      <div><dt>{m.linkReason}</dt><dd><code>{request.link.reason}</code></dd></div>
      <div><dt>{m.transfer}</dt><dd><Metric value={request.transferBytes} messages={m} /></dd></div>
    </dl>
    {request.link.status === "ambiguous" && <p className="measurement-note">{m.ambiguousNative}</p>}
    <LinkedInvocations invocations={invocations} selected={selected} onSelect={setInvocationId} messages={m} />
  </section>;
}

function LinkedInvocations({ invocations, selected, onSelect, messages: m }: LinkedInvocationsProps) {
  if (!selected) {
    return <p className="empty-evidence">{m.noNative}</p>;
  }
  return <>
    {invocations.length > 1 && <label className="invocation-picker">{m.invocation}<select value={selected.id} onChange={(event) => onSelect(event.currentTarget.value)}>{invocations.map((invocation) => <option value={invocation.id} key={invocation.id}>{invocation.id} · {invocation.coverage.status}</option>)}</select></label>}
    <InvocationEvidence key={selected.id} invocation={selected} messages={m} />
  </>;
}

function InvocationEvidence({ invocation, messages: m }: InvocationProps) {
  return <div className="invocation-evidence">
    <div className="section-heading"><h3>{m.invocation} · <code>{invocation.id}</code></h3><span className="evidence-status" data-status={invocation.coverage.status}>{invocation.coverage.status}</span></div>
    <InvocationMeasurements invocation={invocation} messages={m} />
    <InvocationGeography invocation={invocation} messages={m} />
    {invocation.coverage.reasons.length > 0 && <details className="invocation-coverage"><summary>{m.reasons}</summary><ul className="machine-reasons">{invocation.coverage.reasons.map((reason) => <li key={reason}><code>{reason}</code></li>)}</ul></details>}
    <BindingMeasurements invocation={invocation} messages={m} />
    <SpanWaterfall invocation={invocation} messages={m} />
  </div>;
}

function InvocationMeasurements({ invocation, messages: m }: InvocationProps) {
  const resources = invocation.resources;
  const d1 = resources?.d1;
  return <dl className="inline-metrics">
    {INVOCATION_TIMINGS.map(({ key, label }) => <div key={key}><dt>{m[label]}</dt><dd><Metric value={invocation[key]} unit="ms" messages={m} /></dd></div>)}
    {RESOURCE_COUNTS.map(({ key, label }) => <div key={key}><dt>{m[label]}</dt><dd><Metric value={resources?.[key]} messages={m} /></dd></div>)}
    {D1_MEASUREMENTS.map(({ key, label, unit }) => <div key={key}><dt>{m[label]}</dt><dd><Metric value={d1?.[key]} unit={unit} messages={m} /></dd></div>)}
  </dl>;
}

function InvocationGeography({ invocation, messages: m }: InvocationProps) {
  const locations = [
    { label: m.executionColos, colos: invocation.executionColos },
    { label: m.ingressColos, colos: invocation.ingressColos },
    { label: m.serviceColos, colos: invocation.resources?.d1.serviceColos ?? [] },
  ];
  return <dl className="inline-metrics">{locations.map(({ label, colos }) => <div key={label}><dt>{label}</dt><dd>{colos.join(", ") || m.unknown}</dd></div>)}</dl>;
}

function BindingMeasurements({ invocation, messages: m }: InvocationProps) {
  const resources = invocation.resources;
  const d1 = resources?.d1;
  const kv = resources?.kv;
  return <details className="binding-measurements">
    <summary>{m.resources}</summary>
    <p className="measurement-note">{m.timingNote}</p>
    <div className="table-scroll" tabIndex={0} role="region" aria-label={m.resources}><table><caption className="visually-hidden">{m.resources}</caption><thead><tr><th scope="col">{m.metric}</th><th scope="col">{m.d1}</th><th scope="col">{m.kv}</th></tr></thead><tbody>
      <tr><th scope="row">{m.d1Calls} / {m.kvCalls}</th><td><Metric value={d1?.calls} messages={m} /></td><td><Metric value={kv?.calls} messages={m} /></td></tr>
      {BINDING_TIMINGS.map(({ key, label }) => <tr key={key}><th scope="row">{m[label]}</th><td><Metric value={d1?.[key]} unit="ms" messages={m} /></td><td><Metric value={kv?.[key]} unit="ms" messages={m} /></td></tr>)}
      {D1_MEASUREMENTS.filter(({ key }) => key !== "calls" && key !== "bindingSumMs").map(({ key, label, unit }) => <tr key={key}><th scope="row">{m[label]}</th><td><Metric value={d1?.[key]} unit={unit} messages={m} /></td><td aria-label={m.none}>—</td></tr>)}
      {D1_ROWS.map(({ key, label }) => <tr key={key}><th scope="row">{m[label]}</th><td><Metric value={resources?.[key]} messages={m} /></td><td aria-label={m.none}>—</td></tr>)}
    </tbody></table></div>
  </details>;
}

const INVOCATION_TIMINGS = [
  { key: "cpuMs", label: "cpu" }, { key: "wallMs", label: "wall" },
  { key: "handlerResponseMs", label: "handler" }, { key: "streamCompleteMs", label: "stream" },
  { key: "durationMs", label: "nativeDuration" },
] as const;
const RESOURCE_COUNTS = [
  { key: "logicalOperations", label: "operations" }, { key: "fetchCalls", label: "fetchCalls" }, { key: "r2Calls", label: "r2Calls" },
] as const;
const D1_MEASUREMENTS = [
  { key: "calls", label: "d1Calls", unit: undefined }, { key: "statements", label: "d1Statements", unit: undefined },
  { key: "sqlSumMs", label: "sqlSum", unit: "ms" }, { key: "bindingSumMs", label: "bindingSum", unit: "ms" },
] as const;
const BINDING_TIMINGS = [
  { key: "bindingSumMs", label: "bindingSum" }, { key: "activeUnionMs", label: "activeUnion" },
  { key: "overlapMs", label: "overlap" }, { key: "afterHandlerUnionMs", label: "afterHandler" },
] as const;
const D1_ROWS = [{ key: "d1RowsRead", label: "rowsRead" }, { key: "d1RowsWritten", label: "rowsWritten" }] as const;

interface RequestDetailsProps { request: ScenarioRequest; report: ScenarioReport; messages: ViewerMessages }
interface InvocationProps { invocation: ScenarioInvocation; messages: ViewerMessages }

interface LinkedInvocationsProps { invocations: ScenarioInvocation[]; selected: ScenarioInvocation | undefined; onSelect: (id: string) => void; messages: ViewerMessages }
