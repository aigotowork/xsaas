import type { Page, Request, Response as BrowserResponse } from "playwright";

import { scaleE2ETimeout } from "./e2e-environment.mjs";

const responseCompletionTimeoutMs = scaleE2ETimeout(15_000);

/** Observe existing RSC consumers without cloning, draining or replacing their streams. */
export async function observeBrowserResponseBodies(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const observations: BrowserBodyObservation[] = [];
    window.__browserResponseBodies = observations;
    const streams = new WeakMap<ReadableStream<unknown>, BrowserBodyObservation>();
    const nativeFetch = window.fetch;
    window.fetch = function (...args) {
      const [input, options] = args;
      const headers = new Headers(options?.headers ?? (input instanceof Request ? input.headers : undefined));
      const promise = nativeFetch.apply(this, args);
      if (headers.get("rsc") !== "1") {
        return promise;
      }
      const observation: BrowserBodyObservation = {
        url: new URL(input instanceof Request ? input.url : String(input), location.href).href,
        state: "reading",
      };
      observations.push(observation);
      void promise.then((response) => {
        observation.url = response.url;
        if (response.body) {
          streams.set(response.body, observation);
        }
      }, (error: unknown) => {
        observation.state = "failed";
        observation.error = String(error);
      });
      return promise;
    };
    const nativeTee = ReadableStream.prototype.tee;
    ReadableStream.prototype.tee = function () {
      const branches = nativeTee.call(this);
      const observation = streams.get(this);
      if (observation) {
        for (const branch of branches) {
          streams.set(branch, observation);
        }
      }
      return branches;
    };
    const nativeArrayBuffer = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = function () {
      const observation = this.body && streams.get(this.body);
      const promise = nativeArrayBuffer.call(this);
      if (observation) {
        void promise.then((buffer) => {
          if (observation.state !== "failed") {
            observation.state = "complete";
            observation.bytes = buffer.byteLength;
          }
        }, (error: unknown) => {
          observation.state = "failed";
          observation.error = String(error);
        });
      }
      return promise;
    };
  });
}

/** Require body EOF as well as the network terminal; retain Chromium's gzip/tee discrepancy. */
export async function completeBrowserResponse({ page, label, receive, timeoutMs = responseCompletionTimeoutMs }: {
  page: Page; label: string; receive(): Promise<BrowserResponse | null>; timeoutMs?: number;
}): Promise<BrowserResponse> {
  const startedAt = performance.now();
  const terminals = new WeakMap<Request, string | null>();
  let selected: Request | undefined;
  let body: BrowserBodyObservation | undefined;
  let signalTerminal = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const terminal = new Promise<void>((resolve) => { signalTerminal = resolve; });
  function record({ request, failure }: { request: Request; failure: string | null }): void {
    terminals.set(request, failure);
    if (request === selected) {
      signalTerminal();
    }
  }
  const finished = (request: Request) => record({ request, failure: null });
  const failed = (request: Request) => record({ request, failure: request.failure()?.errorText ?? "requestfailed" });
  // Playwright 1.64.1 can leave Response.finished() pending after requestfailed.
  page.on("requestfinished", finished);
  page.on("requestfailed", failed);
  try {
    return await Promise.race([
      (async () => {
        const response = await receive();
        if (!response) {
          throw new Error(`${label}: no response`);
        }
        selected = response.request();
        if (selected.headers().rsc === "1") {
          const handle = await page.waitForFunction((url): BrowserBodyObservation | false => {
            const candidates = window.__browserResponseBodies?.filter((entry) => entry.url === url) ?? [];
            if (candidates.length > 1) {
              return { url, state: "failed", error: "Ambiguous response body identity" };
            }
            return candidates[0]?.state !== "reading" && candidates[0] || false;
          }, response.url(), { timeout: timeoutMs });
          try {
            const observed = await handle.jsonValue();
            if (observed) {
              body = observed;
            }
          } finally {
            await handle.dispose();
          }
          if (body?.state !== "complete") {
            throw new Error(`${label}: body read failed: ${body?.error}`);
          }
        }
        if (!terminals.has(selected)) {
          await terminal;
        }
        const failure = terminals.get(selected);
        // Chromium 156 reports ERR_ABORTED for fully consumed gzip+tee responses. Only
        // independently observed EOF of this exact body can establish completion.
        if (failure !== null && !(failure === "net::ERR_ABORTED" && body?.state === "complete")) {
          throw new Error(`${label}: ${failure}`);
        }
        return response;
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label}: response did not complete within ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    page.off("requestfinished", finished);
    page.off("requestfailed", failed);
    console.info("browser_response", JSON.stringify({ label, elapsedMs: Math.round(performance.now() - startedAt), networkTerminal: selected && terminals.has(selected) ? terminals.get(selected) ?? "requestfinished" : "not-completed", body }));
  }
}

interface BrowserBodyObservation {
  url: string;
  state: "reading" | "complete" | "failed";
  bytes?: number;
  error?: string;
}

declare global {
  interface Window {
    __browserResponseBodies?: BrowserBodyObservation[];
  }
}
