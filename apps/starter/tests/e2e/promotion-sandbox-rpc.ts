/** @aiPurpose Correlate original Sandbox checkout commands with native RPC consumption and network evidence. */
import { randomUUID } from "node:crypto";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import type { Disposable, Page, Request as BrowserRequest } from "playwright";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { browserProblemSchema } from "@xsaas/saas-server/contracts/browser-error.ts";
import { billingPlatformContract } from "@xsaas/saas-server/contracts/public/billing-platform.ts";
import type { CatalogCheckoutCommand } from "@xsaas/saas-client/features/dashboard/billing/history/checkout-draft.ts";

const checkout = billingPlatformContract.startBillingCheckout["~orpc"];
const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
const reporters = new WeakMap<Page, BodyReporter>();

/** @aiPurpose Derive the operation URL from its native identifier and shared browser mount. @aiUsage Supply the current Host origin. */
export function sandboxCheckoutRpcUrl(origin: string): string {
  if (!checkout.route.operationId) {
    throw new Error("sandbox_checkout_operation_id_missing");
  }
  return new URL(`${BROWSER_RPC_BASE_PATH}/${checkout.route.operationId}`, origin).href;
}

/** @aiPurpose Select only the page's native operation fetch. @aiUsage Count every matching submission before decoding its command. */
export function isSandboxCheckoutRequest({ request, page, url }: { request: BrowserRequest; page: Page; url: string }): boolean {
  return request.method() === "POST" && request.url() === url && request.resourceType() === "fetch"
    && request.frame() === page.mainFrame();
}

/** @aiPurpose Validate the observed native envelope against the original selection and replay key. @aiUsage Never create or repair a command here. */
export function readSandboxCheckoutCommand({ body, workspaceId, productRef, originalRequestKey }: {
  body: unknown; workspaceId: string; productRef: { id: string; revision: number }; originalRequestKey?: string;
}): CatalogCheckoutCommand {
  if (!checkout.inputSchema) {
    throw new Error("sandbox_checkout_input_schema_missing");
  }
  let input: unknown;
  try {
    input = codec.deserialize(body);
  } catch {
    throw new Error("sandbox_checkout_original_command_mismatch");
  }
  const parsed = checkout.inputSchema.safeParse(input);
  if (!parsed.success || parsed.data.params.teamId !== workspaceId || parsed.data.body.resource !== undefined
    || parsed.data.body.productRef.id !== productRef.id || parsed.data.body.productRef.revision !== productRef.revision
    || parsed.data.body.quantity !== 1 || (originalRequestKey !== undefined && parsed.data.body.requestKey !== originalRequestKey)) {
    throw new Error("sandbox_checkout_original_command_mismatch");
  }
  return { workspaceId: parsed.data.params.teamId, ...parsed.data.body };
}

/** @aiPurpose Distinguish a canonical RPC result from a typed HTTP refusal. @aiUsage Decode only text consumed by the original browser client. */
export function readSandboxCheckoutResult({ status, contentType, text }: { status: number; contentType: string; text: string }) {
  const mediaType = contentType.split(";")[0].trim();
  let wire: unknown;
  try {
    wire = JSON.parse(text);
  } catch {
    throw new Error("sandbox_checkout_invalid_response_body");
  }
  if (status >= 400 && status <= 599 && mediaType === "application/problem+json" && browserProblemSchema.safeParse(wire).success) {
    return { kind: "refusal" as const };
  }
  if (status !== 200 || mediaType !== "application/json" || !checkout.outputSchema) {
    throw new Error("sandbox_checkout_unexpected_response");
  }
  let output: unknown;
  try {
    output = codec.deserialize(wire);
  } catch {
    throw new Error("sandbox_checkout_invalid_response_body");
  }
  const parsed = checkout.outputSchema.safeParse(output);
  if (!parsed.success) {
    throw new Error("sandbox_checkout_invalid_response_body");
  }
  return { kind: "success" as const, data: parsed.data };
}

/** @aiPurpose Bind browser navigation to the returned original Checkout handoff. @aiUsage Network requests omit URL fragments. */
export function matchesSandboxCheckoutNavigation({ actual, expected }: { actual: string; expected: string }): boolean {
  try {
    const target = new URL(expected);
    target.hash = "";
    return target.protocol === "https:" && target.hostname === "checkout.stripe.com" && !target.username && !target.password
      && new URL(actual).href === target.href;
  } catch {
    return false;
  }
}

/** @aiPurpose Observe the client's own RPC body read and correlate its independent network terminal.
 * @aiUsage Arm before clicking; complete for the selected request, then dispose in finally. No response is reread or replayed. */
export async function observeSandboxCheckoutResponse({ page, url }: { page: Page; url: string }) {
  const reporter = await bodyReporter(page);
  if (reporter.active) {
    throw new Error("sandbox_checkout_observer_already_active");
  }
  const token = randomUUID();
  const terminals = new WeakMap<BrowserRequest, string | null>();
  let selected: BrowserRequest | undefined;
  let bodyReads = 0;
  let resolveBody: (body: ConsumedBody) => void = () => {};
  let resolveTerminal = () => {};
  const consumed = new Promise<ConsumedBody>((resolve) => { resolveBody = resolve; });
  const terminal = new Promise<void>((resolve) => { resolveTerminal = resolve; });
  reporter.active = { token, receive: (body) => { bodyReads++; resolveBody(body); } };

  function record({ request, failure }: { request: BrowserRequest; failure: string | null }): void {
    terminals.set(request, failure);
    if (request === selected) {
      resolveTerminal();
    }
  }
  const finished = (request: BrowserRequest) => record({ request, failure: null });
  const failed = (request: BrowserRequest) => record({ request, failure: request.failure()?.errorText ?? "requestfailed" });
  page.on("requestfinished", finished);
  page.on("requestfailed", failed);

  async function dispose(): Promise<void> {
    page.off("requestfinished", finished);
    page.off("requestfailed", failed);
    if (reporter.active?.token === token) {
      reporter.active = undefined;
    }
    // A Checkout navigation discards the original document and its wrapper before cleanup.
    await page.evaluate((currentToken) => {
      if (window.__sandboxCheckoutRpcObservation?.token === currentToken) {
        window.__sandboxCheckoutRpcObservation.restore();
      }
    }, token).catch(() => {});
    await (await reporter.ready).dispose();
    if (reporters.get(page) === reporter) {
      reporters.delete(page);
    }
  }

  try {
    await page.evaluate(({ target, currentToken }) => {
      if (window.__sandboxCheckoutRpcObservation) {
        throw new Error("sandbox_checkout_observer_already_active");
      }
      const nativeFetch = window.fetch;
      let responses = 0;
      const observedFetch: typeof fetch = function (...args) {
        const [input, options] = args;
        const requestUrl = new URL(input instanceof Request ? input.url : String(input), location.href).href;
        const method = options?.method ?? (input instanceof Request ? input.method : "GET");
        const fetched = nativeFetch.apply(window, args);
        if (requestUrl !== target || method.toUpperCase() !== "POST") {
          return fetched;
        }
        const id = ++responses;
        return fetched.then((response) => {
          const base = { token: currentToken, id, url: response.url, status: response.status, contentType: response.headers.get("content-type") ?? "" };
          function report(result: { state: "complete"; text: string } | { state: "failed" }): void {
            const delivered = window.__sandboxCheckoutRpcReport?.({ ...base, ...result });
            if (delivered) {
              void delivered.catch(() => {});
            }
          }
          const nativeText = response.text;
          response.text = function () {
            const reading = nativeText.call(this);
            void reading.then((text) => report({ state: "complete", text }), () => report({ state: "failed" }));
            return reading;
          };
          const nativeJson = response.json;
          response.json = function () {
            const reading = nativeJson.call(this);
            void reading.then((value: unknown) => report({ state: "complete", text: JSON.stringify(value) ?? "" }), () => report({ state: "failed" }));
            return reading;
          };
          return response;
        });
      };
      window.fetch = observedFetch;
      window.__sandboxCheckoutRpcObservation = {
        token: currentToken,
        restore() {
          if (window.fetch === observedFetch) {
            window.fetch = nativeFetch;
          }
          delete window.__sandboxCheckoutRpcObservation;
        },
      };
    }, { target: url, currentToken: token });
  } catch (error) {
    await dispose();
    throw error;
  }

  return {
    get bodyReads() { return bodyReads; },
    async complete({ request, deadline }: { request: BrowserRequest; deadline: number }) {
      if (!isSandboxCheckoutRequest({ request, page, url })) {
        throw new Error("sandbox_checkout_unexpected_request");
      }
      selected = request;
      if (terminals.has(request)) {
        resolveTerminal();
      }
      const body = await withinSandboxCheckoutDeadline({ deadline, promise: consumed });
      if (body.state !== "complete" || body.id !== 1 || body.url !== url || bodyReads !== 1) {
        throw new Error("sandbox_checkout_consumed_body_not_proven");
      }
      await withinSandboxCheckoutDeadline({ deadline, promise: terminal });
      if (bodyReads !== 1) {
        throw new Error("sandbox_checkout_consumed_body_not_proven");
      }
      const failure = terminals.get(request);
      // Chromium may report ERR_ABORTED after the exact original body was fully consumed.
      if (failure !== null && failure !== "net::ERR_ABORTED") {
        throw new Error("sandbox_checkout_network_transport_failed");
      }
      return { ...body, text: body.text ?? "", networkTerminal: failure ?? "requestfinished" };
    },
    dispose,
  };
}

/** @aiPurpose Preserve the caller's original total deadline through every observation stage. @aiUsage Never renew it on retry or response headers. */
export function sandboxCheckoutRemaining(deadline: number): number {
  const milliseconds = deadline - Date.now();
  if (milliseconds <= 0) {
    throw new Error("sandbox_checkout_original_deadline_exhausted");
  }
  return milliseconds;
}

/** @aiPurpose Bound a native observation without retrying its operation. @aiUsage Pass the unchanged total deadline. */
export async function withinSandboxCheckoutDeadline<T>({ deadline, promise }: { deadline: number; promise: Promise<T> }): Promise<T> {
  const timeout = sandboxCheckoutRemaining(deadline);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promise, new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error("sandbox_checkout_original_deadline_exhausted")), timeout);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

async function bodyReporter(page: Page): Promise<BodyReporter> {
  let reporter = reporters.get(page);
  if (!reporter) {
    const created: BodyReporter = {
      ready: page.exposeBinding("__sandboxCheckoutRpcReport", ({ frame }, body: ConsumedBody) => {
        if (frame === page.mainFrame() && created.active?.token === body.token) {
          created.active.receive(body);
        }
      }),
    };
    reporters.set(page, created);
    reporter = created;
  }
  await reporter.ready;
  return reporter;
}

interface ConsumedBody {
  token: string;
  id: number;
  url: string;
  status: number;
  contentType: string;
  state: "complete" | "failed";
  text?: string;
}

interface BodyReporter {
  ready: Promise<Disposable>;
  active?: { token: string; receive(body: ConsumedBody): void };
}

declare global {
  interface Window {
    __sandboxCheckoutRpcReport?: (body: ConsumedBody) => Promise<void>;
    __sandboxCheckoutRpcObservation?: { token: string; restore(): void };
  }
}
