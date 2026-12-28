/** @aiPurpose Drive the shared app page and preserve diagnostics for the page that failed. */
import { afterAll, afterEach, expect } from "vitest";
import { chromium, type Browser, type BrowserContext, type Locator, type Page, type Request, type Frame, type Response as PlaywrightResponse } from "playwright";
import { createAppRefusalObserver, type RefusalOperation } from "./app-refusal-observer";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { invocationDiagnosticSchema, INVOCATION_ID_HEADER } from "@xsaas/saas-server/contracts/invocation-diagnostic.ts";
import { browserDiagnosticStack } from "@xsaas/saas-client/runtime/browser-diagnostics.ts";

const e2eBaseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const navigationTimeoutMs = scaleE2ETimeout(8_000);
const navigationRetryDelayMs = 200;
const navigationRetryLimit = 5;
const expectationTimeoutMs = scaleE2ETimeout(5_000);
// Only a navigation changes the URL. A soft navigation after a server action also loads the target
// route's RSC payload and client chunks, so a URL wait gets the navigation budget.
const urlChangeTimeoutMs = navigationTimeoutMs;
const absentExpectationTimeoutMs = scaleE2ETimeout(1_500);
const pollIntervalMs = 50;
// A hint only, so not scaled: the value check after each fill is the real guard.
const idleWaitTimeoutMs = 250;
const maxAppDiagnosticEntries = 40;
const maxAppDiagnosticInFlightRequests = 20;
const maxAppDiagnosticTextLength = 800;
const maxAppDiagnosticModuleScripts = 6;
const appDiagnosticRouteSegments = new Set([
  "en", "es", "zh", "sign-in", "sign-up", "forgot-password", "reset-password",
  "docs", "api", "search", "get-session", "public-config", "dashboard", "teams",
  "create", "settings", "_next", "static", "chunks", "css",
]);
// The customer application and administration console use different feedback components.
const appFeedbackSelector = "[data-sonner-toast], .ant-message-notice, .ant-notification-notice";

type AppRole = Parameters<Page["getByRole"]>[0];

interface AppPageErrorCapture {
  entries: string[];
  omitted: number;
}

interface AppPageNetworkCapture {
  events: string[];
  omitted: number;
  inFlight: Map<Request, string>;
  inFlightOmitted: number;
  pendingByCategory: AppPendingRequestCounts;
}

interface AppPendingRequestCounts {
  document: number; staticScript: number; staticStyle: number; script: number; stylesheet: number;
  fetch: number; xhr: number; image: number; font: number; other: number;
}

let browser: Browser | undefined;
let appContext: BrowserContext | undefined;
let appPage: Page | undefined;
let appConsoleErrors: string[] = [];
let appConsoleErrorsOmitted = 0;
let appConsoleCredits: ((() => boolean) | undefined)[] = [];
let activeAppRefusal: { page: Page; observer: ReturnType<typeof createAppRefusalObserver> } | undefined;
let appRefusalObservers: ReturnType<typeof createAppRefusalObserver>[] = [];
let appPageErrorCapture: AppPageErrorCapture = { entries: [], omitted: 0 };
let appRequestUrls: string[] = [];
let appPageNetworkCapture: AppPageNetworkCapture = {
  events: [],
  omitted: 0,
  inFlight: new Map(),
  inFlightOmitted: 0,
  pendingByCategory: emptyAppPendingRequestCounts(),
};
let appScriptsDisabled = false;

async function getBrowser(): Promise<Browser> {
  browser ??= await chromium.launch({ headless: true });
  return browser;
}

/** @aiPurpose Expose the supervised app page for domain-owned rendered-state assertions and diagnostics. @aiUsage After loadAppFrame, observe rendered state or the original native request/response on this page; preserve shared listeners, lifecycle and error assertions without creating another browser. */
export function getAppPage(): Page {
  if (!appPage) {
    throw new Error("Call loadAppFrame before interacting with the app page.");
  }

  return appPage;
}

/** Observe original task assertions without turning network or hydration markers into usability. */
export async function observeAppTask({ run }: {
  run: (mark: (stage: "data-ready" | "usable") => void) => Promise<void>;
}): Promise<void> {
  const page = getAppPage();
  const started = performance.now();
  const stages: { stage: string; elapsedMs: number }[] = [];
  const record = (stage: string) => {
    if (stages.length < maxAppDiagnosticEntries) {
      stages.push({ stage, elapsedMs: Math.round(performance.now() - started) });
    }
  };
  let pendingDocument = false;
  const response = (received: PlaywrightResponse) => {
    const request = received.request();
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      pendingDocument = true;
      record("document-headers");
    }
  };
  const committed = (frame: Frame) => {
    if (frame === page.mainFrame() && pendingDocument) {
      record("document-committed");
      pendingDocument = false;
    }
  };
  const domReady = () => { record("document-dom-ready"); };
  page.on("response", response);
  page.on("framenavigated", committed);
  page.on("domcontentloaded", domReady);
  try {
    await run(record);
    expect(stages.some(({ stage }) => stage === "data-ready")).toBe(true);
    expect(stages.some(({ stage }) => stage === "usable")).toBe(true);
  } catch (error) {
    throw await appendAppPageDiagnostics({ error, extra: `Task stages: ${JSON.stringify(stages)}` });
  } finally {
    page.off("response", response);
    page.off("framenavigated", committed);
    page.off("domcontentloaded", domReady);
    console.info("[E2E workspace task stages]", JSON.stringify(stages));
  }
}

/** @aiPurpose Observe one original refusal without intercepting delivery. @aiUsage Wrap the original action and its business assertions; name the canonical operation, exact status, code and reason. */
export async function expectAppOperationRefusal({ operation, status, code, reason, act }: {
  operation: RefusalOperation; status: number; code: string; reason: string; act: () => Promise<void>;
}): Promise<void> {
  const page = getAppPage();
  if (activeAppRefusal) {
    throw new Error("Expected-refusal observations cannot overlap");
  }
  const observer = createAppRefusalObserver({ origin: page.url(), operation, status, code, reason });
  activeAppRefusal = { page, observer };
  appRefusalObservers.push(observer);
  const requested = (request: Request) => observer.request({
    identity: request, mainFrame: request.frame() === page.mainFrame(),
  });
  const failed = (request: Request) => observer.failed({ identity: request });
  page.on("request", requested);
  page.on("requestfailed", failed);
  const response = page.waitForResponse((received) => received.url() === observer.url, { timeout: expectationTimeoutMs })
    .then(async (received) => observer.response({
      identity: received.request(), actualStatus: received.status(), contentType: received.headers()["content-type"] ?? "",
      body: await received.json().catch(() => null),
    }));
  try {
    await Promise.all([act(), response]);
    observer.verify();
  } finally {
    page.off("request", requested);
    page.off("requestfailed", failed);
    activeAppRefusal = undefined;
  }
}

function safeDiagnosticUrl(value: string): string {
  try {
    const url = new URL(value, e2eBaseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return "[non-HTTP URL]";
    }

    const isStaticAsset = url.pathname.startsWith("/_next/static/");
    const pathname = url.pathname
      .split("/")
      .map((segment) => {
        if (!segment || appDiagnosticRouteSegments.has(segment)) {
          return segment;
        }
        if (isStaticAsset && /^[A-Za-z0-9_~-]+\.(?:js|css|woff2?)$/u.test(segment)) {
          return segment;
        }
        return "[redacted]";
      })
      .join("/");
    return (url.origin + pathname).slice(0, maxAppDiagnosticTextLength);
  } catch {
    return "[unavailable URL]";
  }
}

function summarizeAppBrowserError(value: string): string {
  const kind =
    value.match(/\b(?:TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError|AggregateError)\b/u)?.[0] ??
    "Error";
  const reactCode = value.match(/Minified React error #(\d{1,5})/u)?.[1] ?? "none";
  const status = value.match(/Failed to load resource: the server responded with a status of (\d{3})\b/u)?.[1] ?? "none";
  const networkCode = value.match(/\bnet::(ERR_[A-Z0-9_]{1,64})\b/u)?.[1] ?? "none";
  const nativeClass = status !== "none" ? "resource-response-error"
    : networkCode !== "none" ? "network-error" : kind !== "Error" ? "javascript-error" : "unclassified";
  const mentionsHydration = /hydrat/iu.test(value);
  const mentionsChunk = /chunk|dynamically imported module/iu.test(value);
  const sources = (value.match(/https?:\/\/[^\s)"'<>]+/gu) ?? []).slice(0, 3).map((source) => {
    const location = source.match(/^(.*?)(:\d+:\d+)$/u);
    return location ? safeDiagnosticUrl(location[1]) + location[2] : safeDiagnosticUrl(source);
  });
  return (
    "kind=" + kind + "; nativeClass=" + nativeClass + "; status=" + status + "; networkCode=" + networkCode +
    "; reactCode=" + reactCode + "; mentionsHydration=" + mentionsHydration +
    "; mentionsChunk=" + mentionsChunk +
    "; sources=" + (sources.length > 0 ? sources.join(", ") : "none")
  );
}

function safeDiagnosticText(value: string): string {
  return value
    .replace(/https?:\/\/[^\s"'<>]+/gu, (url) => safeDiagnosticUrl(url))
    .replace(/((?:^|[\s("'=])\/[^\s"'<>?#)]*)\?[^\s"'<>)]*/gu, "$1?[redacted]")
    .replace(
      /\b(authorization|cookie|set-cookie|password|token|secret|api[_-]?key|idempotency[_-]?key|idempotencykey|payload|email|value|code|client[_-]?secret|key|headers|checkoutsessionid|sessionid)\b["']?\s*[:=]\s*("[^"]*"|'[^']*'|[^,\s;}]+)/giu,
      "$1=[redacted]"
    )
    .replace(
      /\b(?:cs|pi|seti|sub|cus|pm|evt|ch|in|inv|tok)_(?:test|live)_[A-Za-z0-9]+|\b(?:sk|rk|pk)_(?:test|live)_[A-Za-z0-9]+|\bwhsec_[A-Za-z0-9]+/giu,
      "[redacted]"
    )
    .slice(0, maxAppDiagnosticTextLength);
}

function pushBoundedAppDiagnostic({ entries, message }: { entries: string[]; message: string }): boolean {
  const omitted = entries.length === maxAppDiagnosticEntries;
  if (omitted) {
    entries.shift();
  }

  entries.push(message);
  return omitted;
}

function recordAppConsoleError({
  message,
  pageCapture,
  expected,
}: {
  message: string;
  pageCapture: AppPageErrorCapture;
  expected?: () => boolean;
}): void {
  const sanitized = safeDiagnosticText(message);
  if (pushBoundedAppDiagnostic({ entries: appConsoleErrors, message: sanitized })) {
    appConsoleErrorsOmitted++;
    appConsoleCredits.shift();
  }
  appConsoleCredits.push(expected);
  if (pushBoundedAppDiagnostic({ entries: pageCapture.entries, message: sanitized })) {
    pageCapture.omitted++;
  }
}

function recordAppNetworkEvent({
  message,
  capture,
}: {
  message: string;
  capture: AppPageNetworkCapture;
}): void {
  if (
    pushBoundedAppDiagnostic({ entries: capture.events, message: safeDiagnosticText(message) })
  ) {
    capture.omitted++;
  }
}

function emptyAppPendingRequestCounts(): AppPendingRequestCounts {
  return { document: 0, staticScript: 0, staticStyle: 0, script: 0, stylesheet: 0, fetch: 0, xhr: 0, image: 0, font: 0, other: 0 };
}

function appRequestCategory(request: Request): keyof AppPendingRequestCounts {
  const pathname = new URL(request.url()).pathname;
  if (pathname.startsWith("/_next/static/")) {
    if (pathname.endsWith(".js")) {
      return "staticScript";
    }
    if (pathname.endsWith(".css")) {
      return "staticStyle";
    }
  }
  const kind = request.resourceType();
  return kind === "document" || kind === "script" || kind === "stylesheet" || kind === "fetch"
    || kind === "xhr" || kind === "image" || kind === "font" ? kind : "other";
}

async function readAppHydrationDiagnostics(page: Page | undefined): Promise<string> {
  if (!page || page.isClosed()) {
    return "[E2E hydration diagnostics] unavailable";
  }
  try {
    const snapshot = await page.locator("html").evaluate((_, limits) => {
      const runtime = window as Window & { __VINEXT_RSC_BOOTSTRAP_STATE__?: unknown; __VINEXT_RSC_ROOT__?: unknown };
      const state = runtime.__VINEXT_RSC_BOOTSTRAP_STATE__;
      const scripts = document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]');
      return {
        // Vinext's "hydrated" marker records hydrateRoot invocation, not a committed field.
        bootstrapState: state === undefined ? "missing" : state === "starting" || state === "hydrated" ? state : "other",
        rootPresent: Boolean(runtime.__VINEXT_RSC_ROOT__),
        documentReadyState: document.readyState,
        observedAtMs: Math.round(performance.now()),
        moduleScriptsTotal: scripts.length,
        moduleScripts: Array.from(scripts).slice(0, limits.maximumScripts).map((script) => {
          const url = new URL(script.src, document.baseURI);
          const timing = performance.getEntriesByName(script.src, "resource").at(-1) as PerformanceResourceTiming | undefined;
          return {
            source: url.origin + url.pathname,
            resourceTimingPresent: timing !== undefined,
            responseComplete: timing !== undefined && timing.responseEnd > 0,
            startMs: timing ? Math.round(timing.startTime) : null,
            responseEndMs: timing ? Math.round(timing.responseEnd) : null,
            durationMs: timing ? Math.round(timing.duration) : null,
          };
        }),
      };
    }, { maximumScripts: maxAppDiagnosticModuleScripts }, { timeout: idleWaitTimeoutMs });
    const safeSnapshot = { ...snapshot, moduleScripts: snapshot.moduleScripts.map((script) => ({ ...script, source: safeDiagnosticUrl(script.source) })) };
    return `[E2E hydration diagnostics] ${JSON.stringify(safeSnapshot)}`;
  } catch {
    return "[E2E hydration diagnostics] unavailable";
  }
}

function formatAppPageDiagnostics({ page = appPage, extra }: { page?: Page; extra?: string } = {}): string {
  if (page && page !== appPage) {
    return [
      `[E2E page diagnostics] page=${safeDiagnosticUrl(page.url())}`,
      "Isolated page: shared app-frame network/error capture does not apply.",
      ...(extra ? [extra] : []),
    ].join("\n");
  }
  const networkCapture = appPageNetworkCapture;
  const pendingRequests = [...networkCapture.inFlight.values()];
  const shownPendingRequests = pendingRequests.slice(0, maxAppDiagnosticInFlightRequests);
  const totalInFlightRequests = pendingRequests.length + networkCapture.inFlightOmitted;
  const browserErrors = appPageErrorCapture.entries.length > 0
    ? appPageErrorCapture.entries.join(" | ")
    : "none";
  const networkEvents = networkCapture.events.length > 0 ? networkCapture.events.join(" | ") : "none";
  const inFlight = shownPendingRequests.length > 0 ? shownPendingRequests.join(" | ") : "none";
  const lines = [
    `[E2E page diagnostics] page=${page ? safeDiagnosticUrl(page.url()) : "[closed]"}`,
    `Browser errors on this page (${appPageErrorCapture.entries.length + appPageErrorCapture.omitted} total): ${browserErrors}`,
    `Recent network responses/failures (${networkCapture.events.length} shown, ` +
      `${networkCapture.omitted} older omitted): ${networkEvents}`,
    `In-flight requests (${totalInFlightRequests} total): ${inFlight}` +
      `${totalInFlightRequests > shownPendingRequests.length ? `; ${totalInFlightRequests - shownPendingRequests.length} additional requests omitted` : ""}`,
    `Outstanding requests by category: ${JSON.stringify(networkCapture.pendingByCategory)}`,
  ];

  if (appPageErrorCapture.omitted > 0) {
    lines[1] += `; ${appPageErrorCapture.omitted} older entries omitted`;
  }

  if (extra) {
    lines.push(extra);
  }

  return lines.join("\n");
}

async function appendAppPageDiagnostics({ error, extra, page = appPage }: { error: unknown; extra?: string; page?: Page }): Promise<Error> {
  let diagnostics = "[E2E page diagnostics] unavailable";
  try {
    diagnostics = formatAppPageDiagnostics({ page, extra }) + "\n" + await readAppHydrationDiagnostics(page);
  } catch {
    // Diagnostics cannot replace the original interaction failure.
  }
  if (page) {
    const scripts = await page.evaluate(() => {
      const loaded = new Map(performance.getEntriesByType("resource").map((entry) => [entry.name, entry.toJSON()]));
      return Array.from(document.scripts).filter((script) => {
        try {
          return new URL(script.src).pathname.startsWith("/_next/static/");
        } catch {
          return false;
        }
      }).filter((script) => !loaded.has(script.src)).slice(0, 20).map((script) => ({
        path: new URL(script.src).pathname.slice(0, 240), status: null,
      }));
    }).catch(() => []);
    diagnostics += "\nPending static scripts (no completed resource entry): " + JSON.stringify(scripts);
  }
  const originalMessage = safeDiagnosticText(error instanceof Error ? error.message : String(error));
  let cause: Error;
  if (error instanceof Error) {
    const stackLines = error.stack?.split("\n").slice(1).map(safeDiagnosticText) ?? [];
    error.message = originalMessage;
    error.stack = [`${error.name}: ${originalMessage}`, ...stackLines].join("\n");
    cause = error;
  } else {
    cause = new Error(originalMessage);
  }
  return new Error(`${originalMessage}\n${diagnostics}`, { cause });
}

function trackAppPageErrors({
  page,
  networkCapture,
}: {
  page: Page;
  networkCapture: AppPageNetworkCapture;
}): AppPageErrorCapture {
  const pageCapture: AppPageErrorCapture = { entries: [], omitted: 0 };
  page.on("console", (message) => {
    if (message.type() !== "error") {
      return;
    }

    const location = message.location();
    if (message.text().startsWith("app.browser.fault ")) {
      let raw: unknown;
      try {
        raw = JSON.parse(message.text().slice("app.browser.fault ".length));
      } catch {
        raw = undefined;
      }
      const diagnostic = invocationDiagnosticSchema.safeParse(raw);
      const stack = raw && typeof raw === "object" && "stack" in raw && typeof raw.stack === "string" ? browserDiagnosticStack(raw.stack) : undefined;
      recordAppConsoleError({ message: `[app.browser.fault] ${diagnostic.success ? JSON.stringify(diagnostic.data) : "invalid diagnostic"}${stack ? ` ${stack}` : ""}`, pageCapture });
      return;
    }
    const source = location.url
      ? `${safeDiagnosticUrl(location.url)}:${location.lineNumber}:${location.columnNumber}`
      : safeDiagnosticUrl(page.url());

    const resourceStatus = message.text().match(/^Failed to load resource: the server responded with a status of (\d{3})(?: \([^\n]*\))?$/u)?.[1];
    const expected = activeAppRefusal?.page === page ? activeAppRefusal.observer.console({
      target: location.url, actualStatus: Number(resourceStatus), nativeResource: resourceStatus !== undefined,
    }) : undefined;
    recordAppConsoleError({ message: `[console.error] ${summarizeAppBrowserError(message.text())} (${source})`, pageCapture, expected });
  });

  page.on("pageerror", (error) => {
    recordAppConsoleError({ message: `[pageerror] ${summarizeAppBrowserError(error.stack || error.message)}`, pageCapture });
  });

  page.on("crash", () => {
    recordAppConsoleError({ message: `[pagecrash] ${safeDiagnosticUrl(page.url())}`, pageCapture });
  });

  page.on("request", (request) => {
    networkCapture.pendingByCategory[appRequestCategory(request)]++;
    const description = `${request.method()} ${safeDiagnosticUrl(request.url())} [${request.resourceType()}]`;
    if (networkCapture.inFlight.size < maxAppDiagnosticInFlightRequests) {
      networkCapture.inFlight.set(request, description);
    } else {
      networkCapture.inFlightOmitted++;
    }
  });

  page.on("response", (response) => {
    const request = response.request();
    const diagnostic = invocationDiagnosticSchema.safeParse({ requestId: response.headers()[INVOCATION_ID_HEADER] });
    const timing = (response.headers()["server-timing"] ?? "").split(", ")
      .filter((entry) => /^app_[a-z_]+;dur=\d+\.\d$/.test(entry)).slice(0, 12).join(", ");
    recordAppNetworkEvent({
      message: `${request.method()} ${safeDiagnosticUrl(request.url())} -> ${response.status()}${diagnostic.success && diagnostic.data.requestId ? ` requestId=${diagnostic.data.requestId}` : ""}${timing ? ` timing=${timing}` : ""}`,
      capture: networkCapture,
    });
  });

  page.on("requestfinished", (request) => {
    finishAppRequest({ request, capture: networkCapture });
  });

  page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText?.match(/^net::ERR_[A-Z_]+$/u)?.[0]
      ?? "request_failed";
    recordAppNetworkEvent({
      message:
        `${request.method()} ${safeDiagnosticUrl(request.url())} failed` +
        `${failure ? ` (${safeDiagnosticText(failure)})` : ""}`,
      capture: networkCapture,
    });
    finishAppRequest({ request, capture: networkCapture });
  });

  return pageCapture;
}

function finishAppRequest({ request, capture }: { request: Request; capture: AppPageNetworkCapture }): void {
  capture.pendingByCategory[appRequestCategory(request)]--;
  if (!capture.inFlight.delete(request) && capture.inFlightOmitted > 0) {
    capture.inFlightOmitted--;
  }
}

async function gotoAppPath({
  page,
  path,
}: {
  page: Page;
  path: string;
}): Promise<void> {
  const url = new URL(path, e2eBaseUrl).toString();

  for (let attempt = 0; attempt <= navigationRetryLimit; attempt++) {
    try {
      await page.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: navigationTimeoutMs,
      });

      return;
    } catch (error) {
      if (!isConnectionRefusedError(error) || attempt === navigationRetryLimit) {
        throw error;
      }

      await page.waitForTimeout(navigationRetryDelayMs);
    }
  }

  throw new Error("Unreachable navigation retry state.");
}

function isConnectionRefusedError(error: unknown): boolean {
  return error instanceof Error && error.message.includes("ERR_CONNECTION_REFUSED");
}

interface NavigateAppFrameOptions {
  // Waits for client fetches after load (see `SessionClientSync`). It does not prove hydration:
  // the click and fill helpers wait for React to own each element.
  waitForNetworkIdle?: boolean;
}

interface LoadAppFrameOptions extends NavigateAppFrameOptions {
  // Keeps the page in its server-rendered state, which is what a user sees before hydration.
  scriptsDisabled?: boolean;
}

export async function loadAppFrame(
  path: string,
  options: LoadAppFrameOptions = {}
): Promise<void> {
  await appContext?.close();

  const activeBrowser = await getBrowser();
  appScriptsDisabled = options.scriptsDisabled === true;
  appRequestUrls = [];
  appContext = await activeBrowser.newContext({ javaScriptEnabled: !appScriptsDisabled });
  appPage = await appContext.newPage();
  appPageNetworkCapture = {
    events: [],
    omitted: 0,
    inFlight: new Map(),
    inFlightOmitted: 0,
    pendingByCategory: emptyAppPendingRequestCounts(),
  };
  appPageErrorCapture = trackAppPageErrors({ page: appPage, networkCapture: appPageNetworkCapture });
  appPage.on("request", (request) => {
    appRequestUrls.push(request.url());
  });
  appPage.setDefaultTimeout(expectationTimeoutMs);
  appPage.setDefaultNavigationTimeout(navigationTimeoutMs);

  await gotoAppPath({ page: appPage, path });

  if (options.waitForNetworkIdle) {
    try {
      await appPage.waitForLoadState("networkidle", { timeout: navigationTimeoutMs });
    } catch (error) {
      throw await appendAppPageDiagnostics({ error });
    }
  }
}

export async function navigateAppFrame(
  path: string,
  options: NavigateAppFrameOptions = {}
): Promise<void> {
  await gotoAppPath({ page: getAppPage(), path });

  if (options.waitForNetworkIdle) {
    try {
      await getAppPage().waitForLoadState("networkidle", { timeout: navigationTimeoutMs });
    } catch (error) {
      throw await appendAppPageDiagnostics({ error });
    }
  }
}

export async function clickAppRole(
  role: AppRole,
  name: string,
  options?: { exact?: boolean; withinDialog?: string; withinRow?: string }
): Promise<void> {
  const page = getAppPage();
  const scope = options?.withinDialog
    ? page.getByRole("dialog", { name: options.withinDialog, exact: true })
    : page;
  const rowScope = options?.withinRow ? scope.getByRole("row", { name: options.withinRow }) : scope;
  const target = rowScope.getByRole(role, { name, exact: options?.exact }).first();
  await clickHydratedLocator(target);
}

/** @aiPurpose Wait for a locator's React owner before clicking. @aiUsage Use for controls in either the shared app frame or an isolated browser context. */
export async function clickHydratedLocator(target: Locator): Promise<void> {
  // A click on server HTML does nothing or starts a native form submit.
  const timeoutAt = Date.now() + expectationTimeoutMs;
  try {
    await waitForReactOwnership({ target, timeoutAt });
    await target.click({ timeout: remainingMs(timeoutAt) });
  } catch (error) {
    const targetEvidence = { count: await target.count().catch(() => -1), markers: await readReactOwnershipMarkers(target) };
    throw await appendAppPageDiagnostics({ error, page: target.page(), extra: "Target failure evidence: " + JSON.stringify(targetEvidence) });
  }
}

export async function fillAppPlaceholder(placeholder: string, value: string): Promise<void> {
  await fillHydratedField({ field: getAppPage().getByPlaceholder(placeholder), value });
}

export async function fillAppLabel({
  label,
  value,
}: {
  label: string;
  value: string;
}): Promise<void> {
  await fillHydratedField({ field: getAppPage().getByLabel(label, { exact: true }), value });
}

export async function expectAppLabelValue({
  label,
  value,
}: {
  label: string;
  value: string;
}): Promise<void> {
  const input = getAppPage().getByLabel(label, { exact: true });
  await input.waitFor({ state: "visible", timeout: expectationTimeoutMs });

  const timeoutAt = Date.now() + expectationTimeoutMs;
  while (Date.now() < timeoutAt) {
    if ((await input.inputValue()) === value) {
      return;
    }

    await getAppPage().waitForTimeout(pollIntervalMs);
  }

  throw new Error(`Expected ${label} to have value ${value}`);
}

export async function expectAppRole(
  role: AppRole,
  name: string,
  options?: { exact?: boolean }
): Promise<void> {
  await getAppPage()
    .getByRole(role, { name, exact: options?.exact })
    .first()
    .waitFor({ state: "visible", timeout: expectationTimeoutMs });
}

export async function expectAppRoleText({
  exact,
  name,
  role,
  text,
}: {
  exact?: boolean;
  name: string;
  role: AppRole;
  text: string;
}): Promise<void> {
  await getAppPage()
    .getByRole(role, { name })
    .getByText(text, { exact })
    .first()
    .waitFor({ state: "visible", timeout: expectationTimeoutMs });
}

/** @aiPurpose Assert the visible choice of a labelled Ant Design Select. @aiUsage Pass its combobox name and the exact selected label. */
export async function expectAppSelectLabel({ name, label }: { name: string; label: string }): Promise<void> {
  const page = getAppPage();
  // AntD gives the combobox role to its input; the selected label is a sibling in the Select.
  const selected = page.locator(".ant-select")
    .filter({ has: page.getByRole("combobox", { name, exact: true }) })
    .locator(".ant-select-selection-item");
  await selected.waitFor({ state: "visible", timeout: expectationTimeoutMs });
  await expect.poll(() => selected.innerText(), { timeout: expectationTimeoutMs }).toBe(label);
}

/** @aiPurpose Verify native ProTable column settings change the rendered table. @aiUsage Open column settings before choosing a column's visibility. */
export async function setAppTableColumnVisibility({ column, visible }: { column: string; visible: boolean }): Promise<void> {
  const page = getAppPage();
  const option = page.getByRole("treeitem")
    .filter({ has: page.getByText(column, { exact: true }) })
    .getByRole("checkbox");
  await option.waitFor({ state: "visible", timeout: expectationTimeoutMs });
  if ((await option.getAttribute("aria-checked")) !== String(visible)) {
    const timeoutAt = Date.now() + expectationTimeoutMs;
    await waitForReactOwnership({ target: option, timeoutAt });
    await option.click({ timeout: remainingMs(timeoutAt) });
  }
  await expect.poll(() => option.getAttribute("aria-checked"), { timeout: expectationTimeoutMs }).toBe(String(visible));
  await page.getByRole("columnheader", { name: column, exact: true })
    .waitFor({ state: visible ? "visible" : "hidden", timeout: expectationTimeoutMs });
}

export async function expectAppText(
  text: string,
  options?: { exact?: boolean }
): Promise<void> {
  await getAppPage()
    .getByText(text, { exact: options?.exact })
    .filter({ visible: true })
    .first()
    .waitFor({ state: "visible", timeout: expectationTimeoutMs });
}

export async function expectAppTextOneOf(texts: readonly string[]): Promise<string> {
  const page = getAppPage();
  const [first, ...rest] = texts;
  let target = page.getByText(first, { exact: true });
  for (const text of rest) {
    target = target.or(page.getByText(text, { exact: true }));
  }
  const visibleTarget = target.filter({ visible: true }).first();
  await visibleTarget.waitFor({ state: "visible", timeout: expectationTimeoutMs });
  return visibleTarget.innerText();
}

// Wait until at least `count` elements match `text`. Use when several fields share
// one central validation message, so a single `.first()` check can't prove each field
// rendered its own error.
export async function expectAppTextCount(
  text: string,
  count: number,
  options?: { exact?: boolean }
): Promise<void> {
  const matches = getAppPage().getByText(text, { exact: options?.exact });
  await matches.first().waitFor({ state: "visible", timeout: expectationTimeoutMs });

  const timeoutAt = Date.now() + expectationTimeoutMs;
  while (Date.now() < timeoutAt) {
    if ((await matches.count()) >= count) {
      return;
    }

    await getAppPage().waitForTimeout(pollIntervalMs);
  }

  throw new Error(`Expected at least ${count} elements matching "${text}"`);
}

export async function expectNoAppText(
  text: string,
  options?: { exact?: boolean }
): Promise<void> {
  await getAppPage()
    .getByText(text, { exact: options?.exact })
    .first()
    .waitFor({ state: "detached", timeout: absentExpectationTimeoutMs });
}

// Distinct from expectNoAppText on purpose: use this where the markup must stay in the document
// and only be hidden, like the server-rendered API reference under its client-side filter.
export async function expectAppTextHidden(
  text: string,
  options?: { exact?: boolean }
): Promise<void> {
  await getAppPage()
    .getByText(text, { exact: options?.exact })
    .first()
    .waitFor({ state: "hidden", timeout: absentExpectationTimeoutMs });
}

export async function expectAppToast(text: string): Promise<void> {
  await getAppPage()
    .locator(appFeedbackSelector)
    .filter({ hasText: text })
    .first()
    .waitFor({ state: "visible", timeout: expectationTimeoutMs });
}

export async function expectNoAppToast(text: string): Promise<void> {
  await getAppPage()
    .locator(appFeedbackSelector)
    .filter({ hasText: text })
    .first()
    .waitFor({ state: "detached", timeout: absentExpectationTimeoutMs });
}

export async function expectAppPathname(pathname: string): Promise<void> {
  await getAppPage().waitForURL((url) => url.pathname === pathname, {
    timeout: urlChangeTimeoutMs,
  });
}

export async function expectAppPathnameStartsWith(pathname: string): Promise<void> {
  await getAppPage().waitForURL((url) => url.pathname.startsWith(pathname), {
    timeout: urlChangeTimeoutMs,
  });
}

export async function expectAppPathnameNot(pathname: string): Promise<void> {
  await getAppPage().waitForURL((url) => url.pathname !== pathname, {
    timeout: urlChangeTimeoutMs,
  });
}

export function getAppCurrentPathname(): string {
  return new URL(getAppPage().url()).pathname;
}

export function getAppCurrentUrl(): string {
  return getAppPage().url();
}

/** Every URL the app page requested since the last loadAppFrame, redirects included. */
export function getAppRequestUrls(): string[] {
  return [...appRequestUrls];
}

/** Clicks a button that starts a full page navigation, waits until the new page loads, and returns the request. */
export async function clickAppRoleAndWaitForNavigation({
  role,
  name,
}: {
  role: AppRole;
  name: string;
}): Promise<Request> {
  const page = getAppPage();
  const mainFrame = page.mainFrame();
  const navigationRequest = page.waitForRequest(
    (request) => request.isNavigationRequest() && request.frame() === mainFrame,
    { timeout: navigationTimeoutMs }
  );
  // The old page is already loaded, so wait for the new document before the load state.
  const navigated = page.waitForEvent("framenavigated", {
    predicate: (frame) => frame === mainFrame,
    timeout: navigationTimeoutMs,
  });

  await page.getByRole(role, { name, exact: true }).first().click();
  const [request] = await Promise.all([navigationRequest, navigated]);
  await page.waitForLoadState("load", { timeout: navigationTimeoutMs });

  return request;
}

/** The value of one cookie in the app page's browser context, or `undefined` when it is absent. */
export async function getAppCookie(name: string): Promise<string | undefined> {
  const cookies = await getAppPage().context().cookies();
  return cookies.find((cookie) => cookie.name === name)?.value;
}

export function fetchAppPath(path: string, init?: RequestInit): Promise<Response> {
  return fetch(new URL(path, e2eBaseUrl), init);
}

afterEach(async ({ task }) => {
  if (appPage && !appPage.isClosed()) {
    await appPage.waitForTimeout(100);
  }

  const rawErrors = [...appConsoleErrors];
  const errors = rawErrors.filter((_message, index) => !appConsoleCredits[index]?.());
  const errorCount = errors.length + appConsoleErrorsOmitted;
  let refusalError: unknown;
  try {
    for (const observer of appRefusalObservers) {
      observer.verify();
    }
  } catch (error) {
    refusalError = error;
  }
  const hydrationDiagnostics = task.result?.state === "fail" || errorCount > 0
    ? "\n" + await readAppHydrationDiagnostics(appPage) : "";
  const diagnostics =
    formatAppPageDiagnostics() + hydrationDiagnostics +
    "\nTest-wide browser errors: " + (rawErrors.length + appConsoleErrorsOmitted) +
    "; expected resource errors: " + (rawErrors.length - errors.length) +
    "; unexpected errors: " + errorCount +
    "; older entries omitted: " + appConsoleErrorsOmitted;
  if (task.result?.state === "fail") {
    console.info(diagnostics);
  }
  let closeError: unknown;

  if (appContext) {
    try {
      await appContext.close();
    } catch (error) {
      closeError = error;
    }
  }

  appContext = undefined;
  appPage = undefined;
  appConsoleErrors = [];
  appConsoleCredits = [];
  appRefusalObservers = [];
  activeAppRefusal = undefined;
  appConsoleErrorsOmitted = 0;
  appPageErrorCapture = { entries: [], omitted: 0 };
  appRequestUrls = [];
  appPageNetworkCapture = {
    events: [],
    omitted: 0,
    inFlight: new Map(),
    inFlightOmitted: 0,
    pendingByCategory: emptyAppPendingRequestCounts(),
  };
  appScriptsDisabled = false;

  if (closeError) {
    throw closeError instanceof Error ? closeError : new Error(String(closeError));
  }

  if (refusalError) {
    throw refusalError;
  }

  if (errorCount > 0) {
    throw new Error(`Browser console/page errors were emitted:\n${errors.join("\n")}\n${diagnostics}`);
  }
});

afterAll(async () => {
  await appContext?.close();
  await browser?.close();
});

// Focus promotes a dehydrated Activity before its controlled field is filled.
export async function fillHydratedField({ field, value }: { field: Locator; value: string }): Promise<void> {
  const page = field.page();
  const timeoutAt = Date.now() + expectationTimeoutMs;

  // Without scripts React never owns the field, so the server HTML keeps the typed text.
  if (appScriptsDisabled) {
    await field.fill(value);
    return;
  }

  while (Date.now() < timeoutAt) {
    try {
      await field.focus({ timeout: remainingMs(timeoutAt) });
      await waitForReactOwnership({ target: field, timeoutAt });
    } catch (error) {
      const markers = await readReactOwnershipMarkers(field);
      const markerSummary = Object.entries(markers)
        .map(([name, present]) => `${name}=${present}`)
        .join(", ");
      throw await appendAppPageDiagnostics({ error, page, extra: `Field DOM/React markers: ${markerSummary}` });
    }
    await field.fill(value, { timeout: remainingMs(timeoutAt) });
    await page.waitForTimeout(pollIntervalMs);

    // A hydration render that suspended can still commit now and clear the text, so fill again.
    // Only form controls have a `value` for React to reset. A rich-text editor owns its text,
    // so its DOM can differ from the typed text, and the check skips it.
    const keptValue = await field.evaluate(
      (node) => ("value" in node ? String(node.value) : null),
      undefined,
      { timeout: remainingMs(timeoutAt) }
    );
    if (keptValue === null || keptValue === value) {
      return;
    }
  }

  throw new Error("Expected a form field to keep its value after hydration");
}

// Vinext hydrates each route segment in its own React Activity after the root commits (see
// `BfcacheActivitySlotBoundary` in vinext/dist/shims/slot.js), so `networkidle` is not enough.
async function waitForReactOwnership({
  target,
  timeoutAt,
}: {
  target: Locator;
  timeoutAt: number;
}): Promise<void> {
  const page = target.page();

  while (Date.now() < timeoutAt) {
    // Reads the node again on each pass, so a node that React replaced is not a dead end.
    const isOwned = await target.evaluate(isOwnedByReact, undefined, {
      timeout: remainingMs(timeoutAt),
    });

    if (isOwned) {
      // React tags the node in the render phase, so an idle main thread usually shows the commit ran.
      await page.evaluate(
        (timeout) =>
          new Promise<void>((resolve) => {
            requestIdleCallback(() => resolve(), { timeout });
          }),
        idleWaitTimeoutMs
      );
      return;
    }

    await page.waitForTimeout(pollIntervalMs);
  }

  throw new Error(`Expected React to hydrate ${String(target)} before the test acts on it`);
}

async function readReactOwnershipMarkers(field: Locator): Promise<Record<string, boolean>> {
  try {
    return await field.first().evaluate((node) => {
      const targetKeys = Object.keys(node);
      let owner = node.parentElement;
      while (owner && !Object.keys(owner).some((key) => key.startsWith("__reactProps$"))) {
        owner = owner.parentElement;
      }
      const ownerKeys = owner ? Object.keys(owner) : [];

      return {
        snapshotAvailable: true,
        elementConnected: node.isConnected,
        elementVisible: node.getClientRects().length > 0,
        elementDisabled: node.matches(":disabled"),
        documentInteractive: node.ownerDocument.readyState !== "loading",
        targetHasReactPropsMarker: targetKeys.some((key) => key.startsWith("__reactProps$")),
        targetHasReactFiberMarker: targetKeys.some((key) => key.startsWith("__reactFiber$")),
        nearestAncestorHasReactPropsMarker: owner !== null,
        nearestAncestorHasReactFiberMarker: ownerKeys.some((key) => key.startsWith("__reactFiber$")),
      };
    }, undefined, { timeout: idleWaitTimeoutMs });
  } catch {
    return { snapshotAvailable: false };
  }
}

// Runs in the browser. CMS HTML (`dangerouslySetInnerHTML`) and DOM that a library adds never get
// React keys, so they count as owned once the nearest React element that renders no children hydrates.
function isOwnedByReact(node: Element): boolean {
  for (let element: Element | null = node; element; element = element.parentElement) {
    const propsKey = Object.keys(element).find((key) => key.startsWith("__reactProps$"));
    if (propsKey) {
      const props: unknown = Object.getOwnPropertyDescriptor(element, propsKey)?.value;
      if (typeof props !== "object" || props === null) {
        continue;
      }
      const children = "children" in props ? props.children : undefined;
      // React renders nothing for undefined, null, booleans, "", and arrays of only those.
      const rendersNoChildren = [children]
        .flat(Infinity)
        .every(
          (child) =>
            child === undefined || child === null || child === "" || typeof child === "boolean"
        );
      return element === node || rendersNoChildren;
    }
  }

  return false;
}

// One deadline per helper call: each Playwright step gets only the time that is left.
function remainingMs(timeoutAt: number): number {
  return Math.max(timeoutAt - Date.now(), pollIntervalMs);
}
