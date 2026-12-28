/** @aiPurpose Verify real signup, delivered native proof and persistent personal Notes in the selected Worker. */
import { readFile } from "node:fs/promises";
import { chromium, type APIResponse, type Page, type Request, type Response } from "playwright";
import { expect, test } from "vitest";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import type { BrowserSessionResponse } from "@xsaas/saas-server/modules/api/schemas/browser-bootstrap.schema.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientFieldnotesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { selectLocalEmailMessages } from "@xsaas/tooling/utils/local-email-log.mjs";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { fieldnotesPassword, fieldnotesStaff } from "../fixtures/accounts.ts";

const { E2E_BASE_URL: baseURL, E2E_PREVIEW_LOG_FILE: previewLog } = getE2ERuntimeEnv();
const origin = new URL(baseURL).origin;
const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientFieldnotesMessages });
const path = (pathname: string) => localizedPathname({ pathname, locale: DEFAULT_LOCALE });

test("self-registers, redeems the captured email proof, then creates, revises and reloads an owned note", async () => {
  await observedJourney(async ({ page, browser }) => {
    const email = `notes-${crypto.randomUUID()}@fieldnotes.test`;
    await browser.goto(path("/sign-up"));
    await page.getByLabel(t.firstName(), { exact: true }).fill("Notes");
    await page.getByLabel(t.lastName(), { exact: true }).fill("Owner");
    await page.getByLabel(t.email(), { exact: true }).fill(email);
    await page.getByLabel(t.password(), { exact: true }).fill(fieldnotesPassword);
    await page.getByLabel(t.confirmPassword(), { exact: true }).fill(fieldnotesPassword);
    await browser.rpc({ operation: "signUp", action: () => page.getByRole("button", { name: t.signUp(), exact: true }).click() });
    await page.getByText(t.checkEmail(), { exact: true }).waitFor();

    expect((await browser.session()) === null).toBe(true);
    const proof = await capturedVerification(email);
    await browser.goto(proof);
    await browser.rpc({ operation: "verifyEmail", destination: path("/workspace"),
      action: () => page.getByRole("button", { name: t.verifyEmail(), exact: true }).click() });
    await page.getByRole("heading", { name: t.notes(), exact: true }).waitFor();
    const session = await browser.session();
    expect(session?.user.email === email && session.user.emailVerified === true).toBe(true);
    const workspaceId = session?.selectedTeam;
    if (!session || !workspaceId) {
      throw new Error("The verified session has no selected workspace");
    }
    expect(session.teams?.some((team) => team.id === workspaceId && team.kind === "personal")).toBe(true);

    await page.getByRole("link", { name: t.newNote(), exact: true }).click();
    await page.getByLabel(t.title(), { exact: true }).fill("Release checklist");
    await page.getByLabel(t.body(), { exact: true }).fill("Initial body");
    await browser.rpc({ operation: "createNote", action: () => page.getByRole("button", { name: t.save(), exact: true }).click() });
    await page.waitForURL((url) => url.pathname.startsWith(path("/workspace") + "/") && url.pathname !== path("/workspace/new"));
    const noteUrl = new URL(page.url());
    const noteId = decodeURIComponent(noteUrl.pathname.split("/").at(-1)!);

    await page.getByLabel(t.body(), { exact: true }).fill("Unsaved draft");
    await page.getByRole("link", { name: t.newNote(), exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: t.cancel(), exact: true }).click();
    expect(await page.getByLabel(t.body(), { exact: true }).inputValue()).toBe("Unsaved draft");

    await browser.apiPost({ operation: "updateNote", status: 200, input: {
      workspaceId, id: noteId, revision: 0, title: "Release checklist", body: "Concurrent edit",
    } });
    await browser.rpc({ operation: "updateNote", status: 409, action: async () => {
      await page.getByRole("button", { name: t.save(), exact: true }).click();
      await page.getByText(t.conflict(), { exact: true }).waitFor();
    } });
    expect(await page.getByLabel(t.body(), { exact: true }).inputValue()).toBe("Unsaved draft");
    page.once("dialog", (dialog) => { void dialog.accept(); });
    await page.getByRole("button", { name: t.reload(), exact: true }).click();
    await expect.poll(() => page.getByLabel(t.body(), { exact: true }).inputValue()).toBe("Concurrent edit");
    await page.getByLabel(t.body(), { exact: true }).fill("Resolved revision");
    await browser.rpc({ operation: "updateNote", action: () => page.getByRole("button", { name: t.save(), exact: true }).click() });
    await page.getByText(t.saved(), { exact: true }).waitFor();

    await browser.apiPost({ operation: "listFieldnotesUsers", status: 403, input: { page: 1 } });
    await browser.rpc({ operation: "signOut", destination: path("/sign-in"),
      action: () => page.getByRole("button", { name: t.signOut(), exact: true }).click() });
    await page.waitForURL((url) => url.pathname === path("/sign-in"));
    await signIn({ page, browser, email, password: fieldnotesPassword, destination: path("/workspace") });
    await page.waitForURL((url) => url.pathname === path("/workspace"));
    await page.getByRole("link", { name: "Release checklist", exact: true }).waitFor();
    await browser.goto(noteUrl.href);
    expect(await page.getByLabel(t.body(), { exact: true }).inputValue()).toBe("Resolved revision");
  });
}, scaleE2ETimeout(90_000));

test("the combined Host exposes staff data only to the actual staff account", async () => {
  await observedJourney(async ({ page, browser }) => {
    await browser.goto(path("/admin"));
    await page.waitForURL((url) => url.pathname === path("/sign-in"));
    await browser.rpc({ operation: "listFieldnotesUsers", action: () => signIn({ page, browser, ...fieldnotesStaff, destination: path("/admin") }) });
    await page.waitForURL((url) => url.pathname === path("/admin"));
    await page.getByText(fieldnotesStaff.email, { exact: true }).waitFor();
  });
});

async function capturedVerification(email: string): Promise<string> {
  const expectedPath = path("/verify-email");
  let proof: string | undefined;
  await expect.poll(async () => {
    const log = await readFile(previewLog, "utf8").catch(() => "");
    for (const message of selectLocalEmailMessages({ log, email })) {
      const content = message.kind === "inline" ? message.value : await readFile(message.value, "utf8").catch(() => "");
      for (const match of content.matchAll(/https?:\/\/[^\s]+/g)) {
        const candidate = URL.parse(match[0]);
        if (candidate?.origin === origin && candidate.pathname === expectedPath && candidate.searchParams.has("token")) {
          proof = candidate.href;
        }
      }
    }
    return Boolean(proof);
  }, { timeout: scaleE2ETimeout(10_000) }).toBe(true);
  if (!proof) {
    throw new Error("No native Fieldnotes verification link captured");
  }
  return proof;
}

async function signIn({ page, browser, email, password, destination }: {
  page: Page; browser: BrowserObservation; email: string; password: string; destination: string;
}) {
  await page.getByLabel(t.email(), { exact: true }).fill(email);
  await page.getByLabel(t.password(), { exact: true }).fill(password);
  await browser.rpc({ operation: "signIn", destination,
    action: () => page.getByRole("button", { name: t.signIn(), exact: true }).click() });
}

async function observedJourney(run: (input: { page: Page; browser: BrowserObservation }) => Promise<void>) {
  const chromiumBrowser = await chromium.launch({ headless: true });
  try {
    const page = await chromiumBrowser.newPage({ baseURL, locale: DEFAULT_LOCALE });
    const browser = observeBrowser(page);
    try {
      await run({ page, browser });
      await browser.assertClean();
    } finally {
      browser.report();
    }
  } finally {
    await chromiumBrowser.close();
  }
}

function observeBrowser(page: Page) {
  const requests = new WeakMap<Request, Receipt>();
  const network: Receipt[] = [];
  const api: { method: string; target: string; status: number; terminal: "finished" }[] = [];
  const faults: { event: string; target: string; detail?: string; conflictConsole?: boolean }[] = [];
  const httpErrors: Receipt[] = [];
  let conflict: { requests: Set<Receipt>; confirmed?: Receipt; nativeMessages: number } | undefined;
  let observingConflict = false;

  page.on("request", (request) => {
    const target = safeTarget(request.url());
    const receipt: Receipt = { method: request.method(), target, resource: request.resourceType(), terminal: "pending" };
    requests.set(request, receipt);
    if (receipt.resource === "document" || target.startsWith("/api/")) {
      network.push(receipt);
    }
    if (observingConflict && isRpc({ request, operation: "updateNote" })) {
      conflict?.requests.add(receipt);
    }
  });
  page.on("response", (response) => {
    const receipt = requests.get(response.request());
    if (receipt) {
      receipt.status = response.status();
      if (receipt.status >= 400) {
        httpErrors.push(receipt);
      }
    }
  });
  page.on("requestfinished", (request) => {
    const receipt = requests.get(request);
    if (receipt) {
      receipt.terminal = "finished";
    }
  });
  page.on("requestfailed", (request) => {
    const receipt = requests.get(request);
    if (receipt) {
      receipt.terminal = "failed";
    }
    const code = request.failure()?.errorText.match(/^net::ERR_[A-Z_0-9]+$/u)?.[0] ?? "transport failure";
    faults.push({ event: "requestfailed", target: safeTarget(request.url()), detail: `${request.method()} ${request.resourceType()} ${code}` });
  });
  page.on("console", (message) => {
    if (message.type() !== "error") {
      return;
    }
    const location = message.location();
    const status = /^Failed to load resource: the server responded with a status of (\d{3})(?: \([^\n]*\))?$/u.exec(message.text())?.[1];
    const conflictConsole = observingConflict && location.url === rpcUrl("updateNote") && status === "409";
    if (conflictConsole && conflict) {
      conflict.nativeMessages++;
    }
    faults.push({ event: "console.error", target: safeTarget(location.url || page.url()),
      detail: `${status ? `resource HTTP ${status}` : "script console error"} @${location.lineNumber}:${location.columnNumber}`, conflictConsole });
  });
  page.on("pageerror", (error) => {
    const detail = ["Error", "TypeError", "ReferenceError", "RangeError", "SyntaxError"].find((name) => name === error.name) ?? "exception";
    faults.push({ event: "pageerror", target: safeTarget(page.url()), detail });
  });
  page.on("crash", () => {
    faults.push({ event: "crash", target: safeTarget(page.url()) });
  });

  async function complete({ response, label, status = 200 }: { response: Response; label: string; status?: number }) {
    expect({ operation: label, status: response.status() }).toEqual({ operation: label, status });
    const receipt = requests.get(response.request());
    await expect.poll(() => receipt?.terminal ?? "pending", {
      timeout: scaleE2ETimeout(15_000), message: `${label} request completion`,
    }).not.toBe("pending");
    expect(receipt?.terminal, `${label} request terminal`).toBe("finished");
    return receipt;
  }

  async function rpc({ operation, action, destination, status = 200 }: {
    operation: Operation; action(): Promise<void>; destination?: string; status?: 200 | 409;
  }) {
    const isConflict = operation === "updateNote" && status === 409;
    if (isConflict) {
      conflict = { requests: new Set(), nativeMessages: 0 };
      observingConflict = true;
    }
    try {
      const returned = destination ? page.waitForResponse((response) => {
        const request = response.request();
        const url = new URL(response.url());
        return request.isNavigationRequest() && request.frame() === page.mainFrame()
          && request.method() === "GET" && url.origin === origin && url.pathname === destination;
      }).catch(() => { throw new Error(`No return document after ${operation}`); }) : undefined;
      const [response, document] = await Promise.all([
        page.waitForResponse((item) => isRpc({ request: item.request(), operation })).catch(() => {
          throw new Error(`No browser response for ${operation}`);
        }),
        returned,
        action(),
      ]);
      const receipt = await complete({ response, label: operation, status });
      if (document) {
        await complete({ response: document, label: safeTarget(document.url()) });
      }
      if (isConflict && conflict) {
        expect(conflict.requests.size, "stale save sends exactly one update").toBe(1);
        if (receipt && conflict.requests.has(receipt)) {
          conflict.confirmed = receipt;
        }
      }
    } finally {
      if (isConflict) {
        observingConflict = false;
      }
    }
  }

  function isRpc({ request, operation }: { request: Request; operation: Operation }) {
    return request.url() === rpcUrl(operation) && request.method() === "POST" && request.resourceType() === "fetch"
      && !request.serviceWorker() && request.frame() === page.mainFrame();
  }

  function checkApi({ response, method, target, status }: { response: APIResponse; method: string; target: string; status: number }) {
    // APIRequestContext resolves after receiving the body; it emits no Page request events.
    expect(response.url() === new URL(target, origin).href, `${method} ${target} target`).toBe(true);
    api.push({ method, target, status: response.status(), terminal: "finished" });
    expect(response.status(), `${method} ${target}`).toBe(status);
  }

  function unexpected() {
    return [
      ...httpErrors.filter((receipt) => receipt !== conflict?.confirmed).map((receipt) => ({ event: "http", ...receipt })),
      ...faults.filter((fault) => !(fault.conflictConsole && conflict?.confirmed && conflict.nativeMessages === 1)),
    ];
  }

  return {
    rpc,
    async goto(target: string) {
      const label = safeTarget(new URL(target, origin).href);
      const response = await page.goto(target).catch(() => {
        throw new Error(`Navigation failed: ${label}`);
      });
      if (!response) {
        throw new Error(`No navigation response: ${label}`);
      }
      await complete({ response, label });
    },
    async session() {
      const target = "/api/get-session";
      const response = await page.request.get(target, { maxRedirects: 0 }).catch(() => {
        throw new Error("Session probe request failed");
      });
      try {
        checkApi({ response, method: "GET", target, status: 200 });
        const body: BrowserSessionResponse = await response.json().catch(() => {
          throw new Error("Invalid session response");
        });
        return body.session;
      } finally {
        await response.dispose();
      }
    },
    async apiPost({ operation, status, input }: { operation: Operation; status: 200 | 403; input: object }) {
      const target = new URL(rpcUrl(operation)).pathname;
      const response = await page.request.post(target, { headers: { origin }, data: { json: input }, maxRedirects: 0 }).catch(() => {
        throw new Error(`API probe failed: ${operation}`);
      });
      try {
        checkApi({ response, method: "POST", target, status });
      } finally {
        await response.dispose();
      }
    },
    async assertClean() {
      await expect.poll(() => network.filter((receipt) => receipt.terminal === "pending"), {
        timeout: scaleE2ETimeout(15_000), message: "related document and API requests completed",
      }).toEqual([]);
      expect(unexpected(), "unexpected Fieldnotes browser errors").toEqual([]);
    },
    report() {
      console.info("fieldnotes_browser", JSON.stringify({
        network, api, errors: unexpected(), expectedConflictConsole: conflict?.confirmed && conflict.nativeMessages === 1,
      }));
    },
  };
}

function rpcUrl(operation: Operation) {
  return `${origin}${BROWSER_RPC_BASE_PATH}/${operation}`;
}

function safeTarget(value: string): string {
  const url = URL.parse(value);
  if (!url || url.origin !== origin) {
    return "non-app source";
  }
  const pathname = url.pathname;
  if (pathname === "/api/get-session" || pathname === "/api/public-config"
    || operations.some((operation) => pathname === `${BROWSER_RPC_BASE_PATH}/${operation}`)) {
    return pathname;
  }
  if (pathname === path("/workspace") || pathname.startsWith(path("/workspace") + "/")) {
    return "Notes document";
  }
  if (pathname.startsWith("/api/")) {
    return "/api/(other)";
  }
  return ["/sign-up", "/verify-email", "/sign-in", "/admin"].find((route) => path(route) === pathname) ?? "other app resource";
}

const operations = ["signUp", "verifyEmail", "createNote", "updateNote", "listNotes", "listFieldnotesUsers", "signOut", "signIn"] as const;
type Operation = typeof operations[number];
type BrowserObservation = ReturnType<typeof observeBrowser>;
interface Receipt {
  method: string;
  target: string;
  resource: string;
  status?: number;
  terminal: "pending" | "finished" | "failed";
}
