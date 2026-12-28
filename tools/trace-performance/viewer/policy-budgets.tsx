/** @aiPurpose Display the native policy beside native audit counts without reevaluating budgets. */
import type { SpanSelector, TraceSampleReport } from "../contracts";
import type { ScenarioBudgetPolicy, ScenarioReport } from "../scenario-contracts";
import type { ViewerMessages } from "./messages";
import { Metric } from "./metric";

/** @aiPurpose Compare declared rules and audit measurements on their shared native scenario/order. @aiUsage Pass the same report rendered and exported by the workspace; absent legacy policy stays unknown. */
export function PolicyBudgets({ report, messages: m }: PolicyBudgetsProps) {
  if (!report.policies) {
    return <p className="measurement-note">{m.policyUnavailable}</p>;
  }
  return <section className="policy-budgets" aria-label={m.declaredBudgets}>
    <h3>{m.declaredBudgets}</h3>
    {report.policies.length === 0 && <p>{m.none}</p>}
    {report.policies.map((policy) => <PolicyBudget key={policy.id} policy={policy} report={report} messages={m} />)}
  </section>;
}

function PolicyBudget({ policy, report, messages: m }: PolicyBudgetProps) {
  const samples = report.audit.samples.filter((sample) => sample.scenarioId === policy.id);
  const population = report.audit.scenarios.find((scenario) => scenario.id === policy.id);
  return <details className="scenario-policy" open>
    <summary><code>{policy.id}</code> · {m.population}: <code>{policy.populationLabel}</code></summary>
    <div className="table-scroll" tabIndex={0} role="region" aria-label={`${m.declaredBudgets} ${policy.id}`}><table><caption className="visually-hidden">{m.declaredBudgets} · {policy.id}</caption><thead><tr><th scope="col">{m.rule}</th><th scope="col">{m.scope}</th><th scope="col">{m.declared}</th><th scope="col">{m.observed}</th></tr></thead><tbody>
      <tr><th scope="row">{m.minimumSamples}</th><td>{m.complete}</td><td>≥ {policy.minimumSamples}</td><td><Metric value={population?.complete ?? null} messages={m} /></td></tr>
      <tr><th scope="row">{m.identityValidations}</th><td><code>invocation</code></td><td>{policy.identity.min}–{policy.identity.max}</td><td><SampleMeasurements samples={samples} values={samples.map((sample) => sample.identityValidations)} messages={m} /></td></tr>
      {policy.d1Budgets.map((budget, index) => <tr key={`d1-${index}`}><th scope="row">{m.d1Calls} #{index + 1}</th><td><BudgetScope selector={budget.scope} /></td><td>≤ {budget.maxCalls}</td><td><SampleMeasurements samples={samples} values={samples.map((sample) => sample.d1BudgetCalls[index] ?? null)} messages={m} /></td></tr>)}
      {policy.featureReads.map((rule, index) => <tr key={`read-${index}`}><th scope="row">{m.scopedReads} #{index + 1}</th><td><BudgetScope selector={rule.selector} /></td><td>{rule.min}–{rule.max}</td><td><SampleMeasurements samples={samples} values={samples.map((sample) => sample.featureReads[index] ?? null)} messages={m} /></td></tr>)}
      <tr><th scope="row">{m.stream}</th><td><code>invocation</code></td><td>{policy.requireStreamCompletion ? m.required : m.optional}</td><td><SampleMeasurements samples={samples} values={samples.map((sample) => sample.streamCompleteMs)} unit="ms" messages={m} /></td></tr>
    </tbody></table></div>
  </details>;
}

function BudgetScope({ selector }: { selector: SpanSelector | "invocation" }) {
  if (selector === "invocation") {
    return <code>invocation</code>;
  }
  const identifiers = [selector.spanName, selector.operationId].filter(Boolean);
  return <code>{identifiers.join(" / ") || "*"}</code>;
}

function SampleMeasurements({ samples, values, unit, messages: m }: SampleMeasurementsProps) {
  if (samples.length === 0) {
    return <span>{m.unknown}</span>;
  }
  return <ul className="audit-measurements">{samples.map((sample, index) => <li key={sample.sample}>{m.auditSample} #{sample.sample} ({sample.status}): <Metric value={values[index] ?? null} unit={unit} messages={m} /></li>)}</ul>;
}

interface PolicyBudgetsProps { report: ScenarioReport; messages: ViewerMessages }
interface PolicyBudgetProps extends PolicyBudgetsProps { policy: ScenarioBudgetPolicy }
interface SampleMeasurementsProps { samples: TraceSampleReport[]; values: (number | null)[]; unit?: string; messages: ViewerMessages }
