/** @aiPurpose One full-run/selection summary policy shared by report construction, import and viewer. */
import type { ScenarioReport, ScenarioRequest } from "../scenario-contracts.ts";

/** @aiPurpose Keep full-run and selected-interaction counts on one deduplication/null policy. @aiUsage Pass only requests from the parsed report; uncertain/missing native evidence keeps resource totals unknown. */
export function summarizeScenarioRequests({ report, requests }: { report: ScenarioReport; requests: ScenarioRequest[] }): ScenarioReport["summary"] {
  const ids = new Set(requests.filter((request) => request.link.status === "exact").flatMap((request) => request.link.invocationIds));
  const invocations = report.invocations.filter((invocation) => ids.has(invocation.id));
  const complete = requests.length > 0 && requests.every((request) => request.link.status === "exact") &&
    invocations.length === ids.size && invocations.every((invocation) => invocation.coverage.complete && invocation.resources !== null);
  const resources = invocations.flatMap((invocation) => invocation.resources ? [invocation.resources] : []);
  return {
    browserRequests: requests.length, exactLinks: requests.filter((request) => request.link.status === "exact").length,
    ambiguousLinks: requests.filter((request) => request.link.status === "ambiguous").length,
    missingLinks: requests.filter((request) => request.link.status === "missing" || request.link.status === "unavailable").length,
    invocations: invocations.length,
    logicalOperations: complete ? resources.reduce((total, resource) => total + resource.logicalOperations, 0) : null,
    d1Calls: complete ? resources.reduce((total, resource) => total + resource.d1.calls, 0) : null,
    d1Statements: complete ? sumKnown(resources.map((resource) => resource.d1.statements)) : null,
    kvCalls: complete ? resources.reduce((total, resource) => total + resource.kv.calls, 0) : null,
    fetchCalls: complete ? resources.reduce((total, resource) => total + resource.fetchCalls, 0) : null,
    r2Calls: complete ? resources.reduce((total, resource) => total + resource.r2Calls, 0) : null,
  };
}


function sumKnown(values: (number | null)[]): number | null {
  return values.includes(null) ? null : values.reduce<number>((total, value) => total + (value ?? 0), 0);
}
