/** @aiPurpose Exact response-Ray/native invocation correlation without clock or path-only guesses. */
import type { NativeTelemetry } from "../contracts.ts";
import type { PrivateBrowserRequest, ScenarioRequest } from "../scenario-contracts.ts";
import { inspectTraceInvocation } from "../audit.ts";
import { normalizeCfRay } from "../telemetry.ts";

/** @aiPurpose Build private candidates from explicit native identities and ancestry. @aiUsage Correlation IDs and pathnames must not be copied to shared output. */
export function nativeInvocationCandidates(native: NativeTelemetry): NativeCandidate[] {
  const candidates = new Map<string, NativeCandidate>();
  for (const row of [...native.invocations, ...native.spans.filter((span) => !span.parentSpanId && span.requestId).map((span) => ({
    traceId: span.traceId, requestId: span.requestId ?? "", method: null, pathname: null, rayId: null,
  }))]) {
    const key = JSON.stringify([row.traceId, row.requestId]);
    let candidate = candidates.get(key);
    if (!candidate) {
      candidate = { key, traceId: row.traceId, requestId: row.requestId, rays: new Set(), method: null, pathname: null,
        conflicting: false, observation: inspectTraceInvocation({ native, traceId: row.traceId, requestId: row.requestId }) };
      candidates.set(key, candidate);
    }
    mergeCandidateMetadata({ candidate, row });
  }
  for (const candidate of candidates.values()) {
    enrichCandidateEvidence(candidate);
  }
  return [...candidates.values()];
}

function mergeCandidateMetadata({ candidate, row }: {
  candidate: NativeCandidate; row: { method: string | null; pathname: string | null; rayId?: string | null };
}): void {
  for (const property of ["method", "pathname"] as const) {
    if (candidate[property] && row[property] && candidate[property] !== row[property]) {
      candidate.conflicting = true;
    }
    candidate[property] ??= row[property];
  }
  const ray = normalizeCfRay(row.rayId);
  if (ray) {
    candidate.rays.add(ray);
  }
}

function enrichCandidateEvidence(candidate: NativeCandidate): void {
  for (const span of candidate.observation.spans.filter((entry) => entry.name === "app.request" || entry.spanId === candidate.observation.root?.spanId)) {
    const ray = normalizeCfRay(span.attributes["cloudflare.ray_id"]);
    if (ray) {
      candidate.rays.add(ray);
    }
    const method = span.attributes["http.request.method"];
    const pathname = span.attributes["url.path"];
    candidate.method ??= typeof method === "string" ? method : null;
    candidate.pathname ??= typeof pathname === "string" ? pathname : null;
  }
  candidate.conflicting ||= candidate.rays.size > 1;
}

/** @aiPurpose Preserve exact/missing/ambiguous link outcomes for every observed request. @aiUsage Assign aliases only after this private selection. */
export function correlateScenarioRequest({ request, requests, candidates }: {
  request: PrivateBrowserRequest; requests: PrivateBrowserRequest[]; candidates: NativeCandidate[];
}): { status: ScenarioRequest["link"]["status"]; reason: ScenarioRequest["link"]["reason"]; candidates: NativeCandidate[] } {
  const ray = normalizeCfRay(request.cfRay);
  if (!ray) {
    return { status: "unavailable", reason: "no_cf_ray", candidates: [] };
  }
  if (request.cacheSource === "browser-cache") {
    return { status: "unavailable", reason: "cached_response_ray", candidates: [] };
  }
  const sameRay = candidates.filter((candidate) => candidate.rays.has(ray));
  const compatible = sameRay.filter((candidate) => candidate.method === request.method && candidate.pathname === request.pathname);
  if (!compatible.length) {
    return { status: "missing", reason: sameRay.length ? "method_path_mismatch" : "no_native_match", candidates: [] };
  }
  if (requests.filter((entry) => normalizeCfRay(entry.cfRay) === ray && entry.method === request.method && entry.pathname === request.pathname).length > 1) {
    return { status: "ambiguous", reason: "duplicate_browser_match", candidates: compatible };
  }
  if (compatible.length > 1 || compatible.some((candidate) => candidate.conflicting)) {
    return { status: "ambiguous", reason: "multiple_native_matches", candidates: compatible };
  }
  return { status: "exact", reason: "exact_cf_ray_method_path", candidates: compatible };
}

export interface NativeCandidate {
  key: string;
  traceId: string;
  requestId: string;
  rays: Set<string>;
  method: string | null;
  pathname: string | null;
  conflicting: boolean;
  observation: ReturnType<typeof inspectTraceInvocation>;
}
