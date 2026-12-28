/** @aiPurpose Record bounded page-visible Playwright request lifecycles without bodies, credentials or URL queries. */
import type { Request, Response } from "playwright";
import { SCENARIO_LIMITS } from "../scenario-contracts.ts";
import type { PrivateBrowserRequest, PrivateBrowserRun, ScenarioInteraction } from "../scenario-contracts.ts";
import { parsePrivateBrowserRun } from "../scenario-report-schema.ts";
import { normalizeCfRay } from "../telemetry.ts";

const STOP_TIMEOUT_MS = 2000;
const STATIC_LABEL = /^[A-Za-z0-9_.:/()[\] -]{1,128}$/;
const HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);
const EDGE_CACHE = new Set(["HIT", "MISS", "BYPASS", "DYNAMIC", "EXPIRED", "STALE", "REVALIDATED", "UPDATING"]);

/** @aiPurpose Wrap existing journey actions and observe page requests. @aiUsage Call step around an awaited real action/assertion, then stop in finally; page-owned worker requests are outside scope. */
export function createScenarioRecorder({ page, scenarioId, environment, release, now = Date.now }: {
  page: ScenarioRecorderPage; scenarioId: string; environment?: string; release?: string; now?: () => number;
}) {
  if (!STATIC_LABEL.test(scenarioId) || (environment !== undefined && !STATIC_LABEL.test(environment)) || (release !== undefined && !STATIC_LABEL.test(release))) {
    throw new Error("Scenario ID must be a static bounded label.");
  }
  const startedAtMs = now();
  const run: PrivateBrowserRun = { version: 1, kind: "scenario-browser-private", scenarioId, environment, release, startedAtMs,
    durationMs: null, status: "unfinished", issues: [], droppedRequests: 0,
    limitations: ["page_only_worker_network_unobserved", "decoded_size_unavailable_from_request_events"], interactions: [], requests: [] };
  const records = new Map<Request, PrivateBrowserRequest>();
  const pending = new Set<Promise<void>>();
  let current: ScenarioInteraction | null = null;
  let stopped = false;
  let finalized = false;
  let stopResult: Promise<PrivateBrowserRun> | null = null;

  function onRequest(request: Request): void {
    if (stopped) {
      return;
    }
    if (run.requests.length >= SCENARIO_LIMITS.requests) {
      run.droppedRequests++;
      note("browser_request_limit");
      return;
    }
    let pathname: string;
    try {
      const url = new URL(request.url());
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        note("unsupported_request_scheme");
        return;
      }
      pathname = url.pathname;
    } catch {
      note("invalid_request_url");
      return;
    }
    const row: PrivateBrowserRequest = {
      id: `request-${run.requests.length + 1}`, interactionId: current?.id ?? null,
      method: HTTP_METHODS.has(request.method()) ? request.method() : "OTHER", pathname, cfRay: null,
      category: category({ resourceType: request.resourceType(), pathname }), startMs: elapsed(), responseMs: null, endMs: null,
      status: "unfinished", statusCode: null, encodedBytes: null, decodedBytes: null, transferBytes: null,
      cacheSource: "unknown", edgeCache: "unknown",
    };
    records.set(request, row);
    run.requests.push(row);
  }

  function onResponse(response: Response): void {
    const row = records.get(response.request());
    if (!row || stopped) {
      return;
    }
    row.responseMs = elapsed();
    row.statusCode = response.status();
    row.cacheSource = response.fromServiceWorker() ? "service-worker" : "unknown";
    track(async () => {
      const [ray, contentType, cache] = await Promise.all([
        response.headerValue("cf-ray"), response.headerValue("content-type"), response.headerValue("cf-cache-status"),
      ]);
      if (finalized) {
        return;
      }
      row.cfRay = normalizeCfRay(ray);
      if (contentType?.toLowerCase().includes("text/x-component")) {
        row.category = "rsc";
      }
      if (cache && EDGE_CACHE.has(cache)) {
        row.edgeCache = cache as PrivateBrowserRequest["edgeCache"];
      }
    });
  }

  function onFinished(request: Request): void {
    const row = records.get(request);
    if (!row || stopped) {
      return;
    }
    row.status = "completed";
    row.endMs = elapsed();
    track(async () => {
      const sizes = await request.sizes();
      if (finalized) {
        return;
      }
      row.encodedBytes = metric(sizes.responseBodySize);
      row.transferBytes = metric(sizes.responseBodySize + sizes.responseHeadersSize);
    });
  }

  function onFailed(request: Request): void {
    const row = records.get(request);
    if (row && !stopped) {
      row.status = "failed";
      row.endMs = elapsed();
    }
  }

  function track(read: () => Promise<void>): void {
    const task = read().catch(() => { note("browser_metadata_unavailable"); }).finally(() => { pending.delete(task); });
    pending.add(task);
  }

  function note(issue: string): void {
    if (!finalized && !run.issues.includes(issue)) {
      run.issues.push(issue);
    }
  }

  function elapsed(): number {
    return Math.max(0, now() - startedAtMs);
  }

  page.on("request", onRequest);
  page.on("response", onResponse);
  page.on("requestfinished", onFinished);
  page.on("requestfailed", onFailed);

  return {
    async step<T>({ label, kind, run: action }: { label: string; kind: ScenarioInteraction["kind"]; run: () => Promise<T> }): Promise<T> {
      if (stopped || current || run.interactions.length >= SCENARIO_LIMITS.interactions || !STATIC_LABEL.test(label)) {
        throw new Error("Steps must be bounded, sequential and use static labels while recording.");
      }
      const interaction: ScenarioInteraction = { id: `step-${run.interactions.length + 1}`, label, kind,
        startMs: elapsed(), endMs: null, status: "unfinished" };
      run.interactions.push(interaction);
      current = interaction;
      try {
        const result = await action();
        interaction.status = "completed";
        return result;
      } catch (error) {
        interaction.status = "failed";
        throw error;
      } finally {
        interaction.endMs = elapsed();
        current = null;
      }
    },
    stop(): Promise<PrivateBrowserRun> {
      stopResult ??= finish();
      return stopResult;
    },
  };

  async function finish(): Promise<PrivateBrowserRun> {
    stopped = true;
    page.off("request", onRequest);
    page.off("response", onResponse);
    page.off("requestfinished", onFinished);
    page.off("requestfailed", onFailed);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => { timer = setTimeout(() => { note("browser_metadata_timeout"); resolve(); }, STOP_TIMEOUT_MS); });
    // The set is bounded by two metadata tasks per recorded request.
    await Promise.race([Promise.allSettled([...pending]), timeout]);
    clearTimeout(timer);
    run.durationMs = elapsed();
    run.status = current ? "unfinished" : run.interactions.some((step) => step.status === "failed") ? "failed" : "completed";
    finalized = true;
    return parsePrivateBrowserRun(structuredClone(run));
  }
}

function category({ resourceType, pathname }: { resourceType: string; pathname: string }): PrivateBrowserRequest["category"] {
  if (resourceType === "document") {
    return "document";
  }
  if (["script", "stylesheet", "image", "font", "media"].includes(resourceType)) {
    return "asset";
  }
  return pathname.startsWith("/api/") ? "api" : "other";
}

function metric(value: number): number | null {
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/** @aiPurpose Native Playwright-compatible observation boundary. @aiUsage Pass an existing Page; callback returns are ignored and page lifecycle remains with the journey. */
export interface ScenarioRecorderPage {
  on(event: "request", listener: (request: Request) => void): unknown;
  on(event: "requestfinished", listener: (request: Request) => void): unknown;
  on(event: "requestfailed", listener: (request: Request) => void): unknown;
  on(event: "response", listener: (response: Response) => void): unknown;
  off(event: "request", listener: (request: Request) => void): unknown;
  off(event: "requestfinished", listener: (request: Request) => void): unknown;
  off(event: "requestfailed", listener: (request: Request) => void): unknown;
  off(event: "response", listener: (response: Response) => void): unknown;
}
