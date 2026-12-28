/** @aiPurpose Fetch only declared public SEO targets within one shared request and byte budget. */
import * as ipaddr from "ipaddr.js";
import { isLocalHostname } from "@xsaas/saas-server/contracts/policy.ts";
import type { SeoCheckLimits, SeoCheckTransport, SeoHttpObservation } from "./contracts";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const RETRY_STATUSES = new Set([429, 502, 503, 504]);
const HEADER_NAMES = ["content-type", "content-language", "cache-control", "age", "cf-cache-status", "vary", "x-robots-tag", "link", "date", "retry-after"];
const HEADER_MAX_CHARS = 2048;
export const SEO_CHECK_USER_AGENTS = {
  standard: "Mozilla/5.0 (compatible; Googlebot/2.1; +https://www.google.com/bot.html)",
  "html-limited": "Twitterbot/1.0",
} as const;

/** @aiUsage Share this executor across XML, robots, page profiles and declared assets in one run. */
export function createSeoHttpSession({ canonicalSiteUrl, transport, limits, allowedUrls, signal }: {
  canonicalSiteUrl: string; transport: SeoCheckTransport; limits: Readonly<SeoCheckLimits>;
  allowedUrls: ReadonlySet<string>; signal?: AbortSignal;
}): SeoHttpSession {
  const site = new URL(canonicalSiteUrl);
  const origin = new URL(transport.fetchOrigin);
  validateTransport({ site, origin, transport });
  const deadlineAt = transport.now() + limits.deadlineMs;
  const observations: SeoHttpObservation[] = [];
  const cache = new Map<string, Promise<SeoHttpResult>>();
  let requestsUsed = 0;
  let bytesRead = 0;

  function remainingFailure(): string | undefined {
    if (signal?.aborted) {
      return "cancelled";
    }
    if (transport.now() >= deadlineAt) {
      return "deadline-exceeded";
    }
    if (requestsUsed >= limits.maxRequests) {
      return "request-budget-exceeded";
    }
    if (bytesRead >= limits.maxTotalBytes) {
      return "byte-budget-exceeded";
    }
    return undefined;
  }

  async function attempt({ url, targetId, profile, maxBytes, accept }: SeoHttpRequest): Promise<SeoHttpResult> {
    const started = transport.now();
    const observation: SeoHttpObservation = {
      observationId: crypto.randomUUID(), targetId, profile, requestUrl: url, finalUrl: url,
      startedAt: new Date(started).toISOString(), finishedAt: new Date(started).toISOString(),
      redirects: [], headers: {}, bytesRead: 0, bodyComplete: false, durationMs: 0,
    };
    observations.push(observation);
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, Math.max(0, Math.min(limits.requestTimeoutMs, deadlineAt - transport.now())));
    let rejectAbort: ((reason: Error) => void) | undefined;
    const aborted = new Promise<never>((__, reject) => { rejectAbort = reject; });
    const rejectOnAbort = () => rejectAbort?.(new Error("request-aborted"));
    controller.signal.addEventListener("abort", rejectOnAbort, { once: true });
    const body = { text: "" };
    try {
      await followRedirects({ request: { url, targetId, profile, maxBytes, accept }, observation, controller, aborted, body });
    } catch {
      observation.failure = signal?.aborted ? "cancelled"
        : transport.now() >= deadlineAt ? "deadline-exceeded" : controller.signal.aborted ? "request-timeout" : "network-error";
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      controller.signal.removeEventListener("abort", rejectOnAbort);
      controller.abort();
      observation.finishedAt = new Date(transport.now()).toISOString();
      observation.durationMs = transport.now() - started;
    }
    return { observation, text: body.text };
  }

  async function followRedirects({ request, observation, controller, aborted, body }: {
    request: SeoHttpRequest; observation: SeoHttpObservation; controller: AbortController;
    aborted: Promise<never>; body: { text: string };
  }): Promise<void> {
    const { url, profile, maxBytes, accept } = request;
    let current = url;
    const visited = new Set<string>();
    while (true) {
      const failure = remainingFailure();
      if (failure) {
        observation.failure = failure;
        break;
      }
      if (!isSeoUrlInScope({ url: current, canonicalSiteUrl }) || !allowedUrls.has(current)) {
        observation.failure = "target-out-of-scope";
        break;
      }
      if (visited.has(current)) {
        observation.failure = "redirect-loop";
        break;
      }
      visited.add(current);
      const target = new URL(current);
      target.protocol = origin.protocol;
      target.host = origin.host;
      requestsUsed++;
      const response = await Promise.race([transport.fetch(target.href, {
        method: "GET", redirect: "manual", credentials: "omit", signal: controller.signal,
        headers: { "user-agent": SEO_CHECK_USER_AGENTS[profile], accept },
      }), aborted]);
      observation.finalUrl = current;
      observation.status = response.status;
      observation.headers = Object.fromEntries(HEADER_NAMES.flatMap((name) => {
        const value = response.headers.get(name);
        return value === null ? [] : [[name, value.slice(0, HEADER_MAX_CHARS)]];
      }));
      if (REDIRECT_STATUSES.has(response.status)) {
        const next = redirectTarget({ response, current, observation });
        if (!next) {
          break;
        }
        current = next;
        continue;
      }
      await readResponseBody({ response, observation, maxBytes, aborted, body });
      break;
    }
  }

  function redirectTarget({ response, current, observation }: { response: Response; current: string; observation: SeoHttpObservation }): string | undefined {
    void response.body?.cancel().catch(() => {});
    const location = response.headers.get("location");
    const next = location ? URL.parse(location, current) : null;
    const allowed = next && isSeoUrlInScope({ url: next.href, canonicalSiteUrl }) && allowedUrls.has(next.href);
    const recordedLocation = allowed ? next.href : next && /^https?:$/u.test(next.protocol) ? `${next.origin}${next.pathname}`.slice(0, HEADER_MAX_CHARS) : "";
    observation.redirects = [...observation.redirects, { url: current, status: response.status, location: recordedLocation }];
    if (!allowed) {
      observation.failure = "redirect-out-of-scope";
      return undefined;
    }
    if (observation.redirects.length > limits.maxRedirects) {
      observation.failure = "redirect-limit-exceeded";
      return undefined;
    }
    return next.href;
  }

  async function readResponseBody({ response, observation, maxBytes, aborted, body }: {
    response: Response; observation: SeoHttpObservation; maxBytes: number; aborted: Promise<never>;
    body: { text: string };
  }): Promise<void> {
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    if (!reader) {
      observation.bodyComplete = true;
      return;
    }
    try {
      while (true) {
        const chunk = await Promise.race([reader.read(), aborted]);
        if (chunk.done) {
          body.text += decoder.decode();
          observation.bodyComplete = true;
          break;
        }
        const available = Math.max(0, Math.min(maxBytes - observation.bytesRead, limits.maxTotalBytes - bytesRead));
        const accepted = chunk.value.subarray(0, available);
        body.text += decoder.decode(accepted, { stream: true });
        observation.bytesRead += accepted.byteLength;
        bytesRead += accepted.byteLength;
        if (accepted.byteLength < chunk.value.byteLength) {
          observation.failure = available === limits.maxTotalBytes - (bytesRead - accepted.byteLength)
            ? "byte-budget-exceeded" : "body-limit-exceeded";
          break;
        }
      }
    } finally {
      if (!observation.bodyComplete) {
        void reader.cancel().catch(() => {});
      }
      reader.releaseLock();
    }
  }

  async function request(options: SeoHttpRequest): Promise<SeoHttpResult> {
    const first = await attempt(options);
    if ((first.observation.failure === "network-error" || RETRY_STATUSES.has(first.observation.status ?? 0)) && !remainingFailure()) {
      const retryAfter = first.observation.headers["retry-after"];
      if (retryAfter) {
        const delay = /^\d+$/u.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - transport.now();
        if (!Number.isFinite(delay) || delay > 0) {
          first.observation.failure = "retry-deferred";
          return first;
        }
      }
      return attempt(options);
    }
    return first;
  }

  return {
    observations,
    get requestsUsed() { return requestsUsed; },
    get failure() { return remainingFailure(); },
    fetch(options) {
      const key = JSON.stringify([options.url, options.profile, options.accept, options.maxBytes]);
      let result = cache.get(key);
      if (!result) {
        result = request(options);
        cache.set(key, result);
      }
      return result;
    },
  };
}

/** @aiUsage Validate discovered and redirected URLs before including them in the run allowlist. */
export function isSeoUrlInScope({ url, canonicalSiteUrl }: { url: string; canonicalSiteUrl: string }): boolean {
  if (url.length > 8192 || /[\s\\\u0000-\u001f\u007f]/u.test(url)) {
    return false;
  }
  const target = URL.parse(url);
  const site = URL.parse(canonicalSiteUrl);
  if (!target || !site || target.origin !== site.origin || target.username || target.password || target.hash) {
    return false;
  }
  const base = site.pathname.replace(/\/$/u, "");
  if (target.pathname !== base && !target.pathname.startsWith(`${base}/`)) {
    return false;
  }
  try {
    return !/[\\\u0000-\u0020\u007f]/u.test(decodeURIComponent(target.pathname))
      && !/%(?:2f|5c)/iu.test(target.pathname);
  } catch {
    return false;
  }
}

function validateTransport({ site, origin, transport }: { site: URL; origin: URL; transport: SeoCheckTransport }): void {
  if (!/^https?:$/u.test(site.protocol) || site.username || site.password || site.search || site.hash
    || origin.href !== `${origin.origin}/` || origin.username || origin.password) {
    throw new Error("CHECK_TRANSPORT_INVALID");
  }
  const hostname = origin.hostname.replace(/^\[|\]$/gu, "");
  const local = isLocalHostname(origin.hostname);
  if (transport.runtimeKind === "local") {
    if (!local || !/^https?:$/u.test(origin.protocol)) {
      throw new Error("CHECK_TRANSPORT_INVALID");
    }
    return;
  }
  if (origin.origin !== site.origin || origin.protocol !== "https:" || local
    || (ipaddr.isValid(hostname) && ipaddr.process(hostname).range() !== "unicast")) {
    throw new Error("CHECK_TRANSPORT_INVALID");
  }
}

interface SeoHttpRequest {
  url: string; targetId: string; profile: SeoHttpObservation["profile"]; maxBytes: number; accept: string;
}
interface SeoHttpResult { observation: SeoHttpObservation; text: string }
export interface SeoHttpSession {
  observations: SeoHttpObservation[];
  readonly requestsUsed: number;
  readonly failure: string | undefined;
  fetch: (options: SeoHttpRequest) => Promise<SeoHttpResult>;
}
