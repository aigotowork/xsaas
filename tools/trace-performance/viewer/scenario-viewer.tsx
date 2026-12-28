/** @aiPurpose Own safe local import/export and the interaction-to-request diagnostic workspace. */
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { SCENARIO_LIMITS } from "../scenario-contracts";
import type { ScenarioReport, ScenarioRequest } from "../scenario-contracts";
import { parseScenarioReport } from "../scenario-report-schema";
import { summarizeScenarioRequests } from "../scenario-report";
import sample from "../example-scenario-rich-report.json";
import { Metric } from "./metric";
import { viewerMessages } from "./messages";
import type { ViewerLocale, ViewerMessages } from "./messages";
import { RequestDetails } from "./request-details";
import { PolicyBudgets } from "./policy-budgets";

/**
 * @aiPurpose Inspect one validated scenario report using the same data exported for Agents.
 * @aiUsage Mount in the standalone host; files stay local and sample evidence is explicitly marked.
 * @aiBehavior A failed import preserves the current report; a successful import resets evidence selection.
 */
export function ScenarioViewer() {
  const [locale, setLocale] = useState<ViewerLocale>("en");
  const [dark, setDark] = useState(false);
  const file = useReportFile();
  const m = viewerMessages(locale);
  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : locale;
    document.documentElement.classList.toggle("dark", dark);
    document.title = m.title;
  }, [locale, dark, m.title]);
  return <div className="scenario-viewer">
    <header className="viewer-toolbar">
      <h1>{m.title}</h1>
      <div className="viewer-actions">
        <ReportFileControls file={file} messages={m} />
        <AppearanceControls locale={locale} onLocale={setLocale} dark={dark} onDark={setDark} messages={m} />
      </div>
    </header>
    <ReportFeedback file={file} messages={m} />
    {file.loaded ? <ReportWorkspace key={file.loaded.sequence} loaded={file.loaded} messages={m} /> : <main className="viewer-empty"><h2>{m.empty}</h2><p>{m.emptyHelp}</p></main>}
  </div>;
}

function useReportFile() {
  const [loaded, setLoaded] = useState<LoadedReport | null>(null);
  const [feedback, setFeedback] = useState<"invalid" | "tooLarge" | "downloaded" | null>(null);
  const [loading, setLoading] = useState(false);
  const importSequence = useRef(0);
  function closeReport() {
    importSequence.current += 1;
    setLoading(false);
    setLoaded(null);
    setFeedback(null);
  }

  function openSample() {
    importSequence.current += 1;
    setLoading(false);
    setFeedback(null);
    try {
      setLoaded({ report: parseScenarioReport(sample), sample: true, sequence: importSequence.current });
    } catch {
      setFeedback("invalid");
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) {
      return;
    }
    const sequence = ++importSequence.current;
    setFeedback(null);
    if (file.size > SCENARIO_LIMITS.fileBytes) {
      setLoading(false);
      setFeedback("tooLarge");
      return;
    }
    setLoading(true);
    try {
      const report = parseScenarioReport(await file.text());
      commitImport({ sequence, update: () => setLoaded({ report, sample: false, sequence }) });
    } catch {
      commitImport({ sequence, update: () => setFeedback("invalid") });
    } finally {
      commitImport({ sequence, update: () => setLoading(false) });
    }
  }

  function downloadReport() {
    if (!loaded) {
      return;
    }
    const blob = new Blob([`${JSON.stringify(loaded.report, null, 2)}\n`], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = loaded.sample ? "sample-scenario-report.json" : "scenario-report.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    setFeedback("downloaded");
  }

  function commitImport({ sequence, update }: { sequence: number; update: () => void }) {
    if (sequence === importSequence.current) {
      update();
    }
  }
  return { loaded, feedback, loading, closeReport, openSample, importFile, downloadReport };
}

function ReportFileControls({ file, messages: m }: ReportFileProps) {
  return <>
    <label className="import-control">{m.import}<input type="file" accept="application/json,.json" onChange={(event) => { void file.importFile(event); }} /></label>
    <button type="button" onClick={file.openSample}>{m.sample}</button>
    <button type="button" onClick={file.downloadReport} disabled={!file.loaded}>{m.download}</button>
    <button type="button" onClick={file.closeReport} disabled={!file.loaded && !file.loading}>{m.clear}</button>
  </>;
}

function AppearanceControls({ locale, onLocale, dark, onDark, messages: m }: AppearanceProps) {
  function selectLocale(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.currentTarget.value;
    if (value === "en" || value === "zh" || value === "es") {
      onLocale(value);
    }
  }
  return <>
    <label className="compact-control">{m.language}<select value={locale} onChange={selectLocale}><option value="en">English</option><option value="zh">中文</option><option value="es">Español</option></select></label>
    <label className="compact-control">{m.theme}<select value={dark ? "dark" : "light"} onChange={(event) => onDark(event.currentTarget.value === "dark")}><option value="light">{m.light}</option><option value="dark">{m.dark}</option></select></label>
  </>;
}

function ReportFeedback({ file, messages: m }: ReportFileProps) {
  const { feedback, loading } = file;
  return <div className="viewer-feedback" aria-live="polite" aria-atomic="true">
    {loading && <p role="status">{m.loading}</p>}
    {feedback && <p role={feedback === "downloaded" ? "status" : "alert"}>{m[feedback]}</p>}
  </div>;
}

function ReportWorkspace({ loaded, messages: m }: WorkspaceProps) {
  const { report } = loaded;
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [link, setLink] = useState("all");
  const [requestId, setRequestId] = useState<string | null>(null);
  const requests = selectInteractionRequests({ requests: report.requests, interactionId });
  const visibleRequests = filterRequests({ requests, query, link });
  const selected = visibleRequests.find((request) => request.id === requestId) ?? visibleRequests[0] ?? null;
  const summary = interactionId === null ? report.summary : summarizeScenarioRequests({ report, requests });
  const interaction = report.interactions.find((step) => step.id === interactionId);
  const scopeLabel = interaction?.label ?? (interactionId === "unassigned" ? m.unassigned : m.allRequests);

  function selectInteraction(id: string | null) {
    setInteractionId(id);
    setRequestId(null);
    setQuery("");
    setLink("all");
  }

  return (
    <>
      <RunOverview loaded={loaded} messages={m} />
      <div className="evidence-workspace">
        <InteractionRail report={report} interactionId={interactionId} onSelect={selectInteraction} messages={m} />
        <main className="request-workspace">
          <section className="request-evidence" aria-labelledby="requests-heading">
            <div className="section-heading"><h2 id="requests-heading" tabIndex={-1}>{m.requests} · {scopeLabel}</h2><span>{visibleRequests.length} / {requests.length}</span></div>
            <ResourceSummary summary={summary} messages={m} />
            <div className="request-filters">
              <label>{m.searchRequests}<input type="search" value={query} placeholder={m.searchPlaceholder} onChange={(event) => setQuery(event.currentTarget.value)} /></label>
              <label>{m.traceFilter}<select value={link} onChange={(event) => setLink(event.currentTarget.value)}><option value="all">{m.allLinks}</option>{LINK_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
              <button type="button" onClick={() => { setQuery(""); setLink("all"); }}>{m.resetFilters}</button>
            </div>
            {visibleRequests.length > 0 ? <RequestTable requests={visibleRequests} selectedId={selected?.id ?? null} onSelect={setRequestId} messages={m} /> : <p className="empty-evidence">{requests.length === 0 ? m.noRequests : m.noMatches}</p>}
          </section>
          {selected ? <RequestDetails key={selected.id} request={selected} report={report} messages={m} /> : <p>{m.noSelection}</p>}
          <CoverageDetails report={report} messages={m} />
        </main>
      </div>
    </>
  );
}

function InteractionRail({ report, interactionId, onSelect, messages: m }: InteractionRailProps) {
  return (
        <aside className="interaction-rail" aria-label={m.interactions}>
          <h2>{m.interactions}</h2>
          <nav aria-label={m.interactions}>
            <button type="button" aria-pressed={interactionId === null} onClick={() => onSelect(null)}>{m.allRequests}</button>
            <ol>{report.interactions.map((step) => <li key={step.id}><button type="button" aria-pressed={interactionId === step.id} onClick={() => onSelect(step.id)}><strong>{step.label}</strong><span className="row-meta"><code>{step.id}</code> · {step.kind} · {step.status}</span><span className="row-meta"><Metric value={step.startMs} unit="ms" messages={m} /> → <Metric value={step.endMs} unit="ms" messages={m} /> · <Metric value={step.endMs === null ? null : step.endMs - step.startMs} unit="ms" messages={m} /></span></button></li>)}</ol>
            {report.interactions.length === 0 && <p>{m.noInteractions}</p>}
            {report.requests.some((request) => request.interactionId === null) && <button type="button" aria-pressed={interactionId === "unassigned"} onClick={() => onSelect("unassigned")}>{m.unassigned}</button>}
          </nav>
        </aside>
  );
}

function RunOverview({ loaded, messages: m }: WorkspaceProps) {
  const { report } = loaded;
  const captured = report.run.capturedAtMs === undefined ? null : new Date(report.run.capturedAtMs);
  const capturedLabel = captured && Number.isFinite(captured.getTime()) ? captured.toISOString() : m.unknown;
  return (
      <section className="run-overview" aria-label={m.run}>
        <dl className="inline-metrics">
          <div><dt>{m.scenario}</dt><dd><code>{report.run.scenarioId}</code></dd></div>
          <div><dt>{m.run}</dt><dd><code>{report.run.id}</code></dd></div>
          <div><dt>{m.status}</dt><dd>{report.run.status}</dd></div>
          <div><dt>{m.elapsed}</dt><dd><Metric value={report.run.durationMs} unit="ms" messages={m} /></dd></div>
          <div><dt>{m.coverageStatus}</dt><dd className="evidence-status" data-status={report.coverage.status}>{report.coverage.status}</dd></div>
          <div><dt>{m.budgetStatus}</dt><dd className="evidence-status" data-status={report.audit.status}>{report.audit.status}</dd></div>
          <div><dt>{m.capturedAt}</dt><dd>{capturedLabel}</dd></div>
          <div><dt>{m.environment}</dt><dd><code>{report.run.environment ?? m.unknown}</code></dd></div>
          <div><dt>{m.release}</dt><dd><code>{report.run.release ?? m.unknown}</code></dd></div>
        </dl>
        {loaded.sample && <p className="sample-notice"><strong>{m.sampleLabel}</strong> · {m.sampleHelp}</p>}
      </section>
  );
}

function ResourceSummary({ summary, messages: m }: SummaryProps) {
  const metrics = [
    { label: m.operations, value: summary.logicalOperations },
    { label: m.d1Calls, value: summary.d1Calls },
    { label: m.d1Statements, value: summary.d1Statements },
    { label: m.kvCalls, value: summary.kvCalls },
    { label: m.fetchCalls, value: summary.fetchCalls },
    { label: m.r2Calls, value: summary.r2Calls },
  ];
  return <div className="resource-summary">
    <dl className="inline-metrics">
      <div><dt>{m.requests}</dt><dd>{summary.browserRequests}</dd></div>
      <div><dt>{m.linked}</dt><dd>{summary.exactLinks}</dd></div>
      <div><dt>{m.missing}</dt><dd>{summary.missingLinks}</dd></div>
      <div><dt>{m.ambiguous}</dt><dd>{summary.ambiguousLinks}</dd></div>
    </dl>
    <div className="table-scroll" tabIndex={0} role="region" aria-label={m.resources}><table className="resource-table"><caption>{m.resources}</caption><thead><tr>{metrics.map(({ label }) => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody><tr>{metrics.map(({ label, value }) => <td key={label}><Metric value={value} messages={m} /></td>)}</tr></tbody></table></div>
    <p className="measurement-note">{m.observedOnly}</p>
  </div>;
}

function RequestTable({ requests, selectedId, onSelect, messages: m }: RequestTableProps) {
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={m.requests}><table className="request-table"><caption className="visually-hidden">{m.requests}</caption><thead><tr><th scope="col">{m.request}</th><th scope="col">{m.category}</th><th scope="col">{m.state}</th><th scope="col">{m.start}</th><th scope="col">{m.ttfb}</th><th scope="col">{m.elapsed}</th><th scope="col">{m.encoded} / {m.decoded}</th><th scope="col">{m.cache}</th><th scope="col">{m.trace}</th></tr></thead><tbody>{requests.map((request) => <tr className="evidence-row" key={request.id} data-selected={selectedId === request.id}><th scope="row"><button className="evidence-select" type="button" aria-pressed={selectedId === request.id} onClick={() => onSelect(request.id)}><strong>{request.method} {request.routeLabel}</strong><code className="row-meta">{request.id}</code></button></th><td>{request.category}</td><td>{request.status}<span className="row-meta">{request.statusCode ?? m.unknown}</span></td><td><Metric value={request.startMs} unit="ms" messages={m} /></td><td><Metric value={request.responseMs === null ? null : request.responseMs - request.startMs} unit="ms" messages={m} /></td><td><Metric value={request.endMs === null ? null : request.endMs - request.startMs} unit="ms" messages={m} /></td><td><Metric value={request.encodedBytes} messages={m} /><span className="row-meta"><Metric value={request.decodedBytes} messages={m} /></span></td><td>{request.cacheSource}<span className="row-meta">{request.edgeCache}</span></td><td><span className="link-status" data-status={request.link.status}>{request.link.status}</span></td></tr>)}</tbody></table></div>;
}

function CoverageDetails({ report, messages: m }: CoverageProps) {
  return <details className="coverage-details"><summary>{m.coverage} · {report.coverage.status} / {report.audit.status}</summary>
    <dl className="inline-metrics"><div><dt>{m.sampling}</dt><dd><Metric value={report.coverage.headSamplingRate * 100} unit="%" messages={m} /></dd></div><div><dt>{m.dropped}</dt><dd>{report.coverage.droppedRequests}</dd></div></dl>
    <h3>{m.reasons}</h3><ul className="machine-reasons">{report.coverage.reasons.map((reason) => <li key={reason}><code>{reason}</code></li>)}</ul>
    <h3>{m.limitations}</h3><ul className="machine-reasons">{report.coverage.limitations.map((limitation) => <li key={limitation}><code>{limitation}</code></li>)}</ul>
    <h3>{m.auditIssues}</h3><ul className="machine-reasons">{report.audit.issues.map((issue) => <li key={issue}><code>{issue}</code></li>)}</ul>
    <div className="table-scroll" tabIndex={0} role="region" aria-label={m.budgetStatus}><table><caption>{m.budgetStatus}</caption><thead><tr><th scope="col">{m.scenario}</th><th scope="col">{m.status}</th><th scope="col">{m.observed}</th><th scope="col">{m.complete}</th><th scope="col">{m.required}</th></tr></thead><tbody>{report.audit.scenarios.map((scenario) => <tr key={scenario.id}><th scope="row"><code>{scenario.id}</code></th><td>{scenario.status}</td><td>{scenario.observed}</td><td>{scenario.complete}</td><td>{scenario.required}</td></tr>)}</tbody></table></div>
    <PolicyBudgets report={report} messages={m} />
    {report.audit.samples.map((auditSample) => <details key={auditSample.sample}><summary>{m.auditSample} #{auditSample.sample} · {auditSample.scenarioId} · {auditSample.status}</summary><h3>{m.auditIssues}</h3><ul className="machine-reasons">{auditSample.issues.map((issue) => <li key={issue}><code>{issue}</code></li>)}</ul><h3>{m.violations}</h3><ul className="machine-reasons">{auditSample.violations.map((violation) => <li key={violation}><code>{violation}</code></li>)}</ul></details>)}
  </details>;
}

const LINK_STATUSES = ["exact", "missing", "ambiguous", "unavailable"];

interface LoadedReport {
  report: ScenarioReport;
  sample: boolean;
  sequence: number;
}
interface WorkspaceProps { loaded: LoadedReport; messages: ViewerMessages }
interface SummaryProps { summary: ScenarioReport["summary"]; messages: ViewerMessages }
interface RequestTableProps { requests: ScenarioRequest[]; selectedId: string | null; onSelect: (id: string) => void; messages: ViewerMessages }
interface CoverageProps { report: ScenarioReport; messages: ViewerMessages }

function selectInteractionRequests({ requests, interactionId }: { requests: ScenarioRequest[]; interactionId: string | null }) {
  if (interactionId === null) {
    return requests;
  }
  const selectedId = interactionId === "unassigned" ? null : interactionId;
  return requests.filter((request) => request.interactionId === selectedId);
}

function filterRequests({ requests, query, link }: { requests: ScenarioRequest[]; query: string; link: string }) {
  const normalized = query.trim().toLowerCase();
  return requests.filter((request) => {
    const text = `${request.method} ${request.routeLabel} ${request.id} ${request.category}`;
    return (link === "all" || request.link.status === link) && text.toLowerCase().includes(normalized);
  });
}

interface ReportFileProps { file: ReturnType<typeof useReportFile>; messages: ViewerMessages }
interface AppearanceProps { locale: ViewerLocale; onLocale: (locale: ViewerLocale) => void; dark: boolean; onDark: (dark: boolean) => void; messages: ViewerMessages }
interface InteractionRailProps { report: ScenarioReport; interactionId: string | null; onSelect: (id: string | null) => void; messages: ViewerMessages }
