/** @aiPurpose Verify locale-only SPA bootstrap and passive revalidation avoid duplicate private reads. */
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { chromium, type Page, type Request } from "playwright";
import { expect, test } from "vitest";

import { createScenarioRecorder } from "../../../../tools/trace-performance/scenario/scenario-recorder.ts";
import type { PrivateBrowserRun } from "../../../../tools/trace-performance/scenario-contracts.ts";
import { isSharedWorkspaceCreationEnabled } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { teamContract } from "@xsaas/saas-server/contracts/public/teams.ts";
import { workspaceBrowserContract } from "@xsaas/saas-server/contracts/browser/workspaces.ts";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { AUTH_COPY, DEFAULT_MESSAGES, SEEDED_MEMBER_EMAIL, SEEDED_USER_PASSWORD } from "./auth-helpers";
import { clickHydratedLocator, fillHydratedField } from "./app-frame";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";

test("bootstraps one HTTP identity and combines passive checks without refreshing an unchanged page", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: "allow", locale: DEFAULT_LOCALE });
  const page = await context.newPage();
  const recorder = createScenarioRecorder({ page, scenarioId: "navigation-performance" });
  const requests: Request[] = [];
  page.on("request", (request) => requests.push(request));
  const base = getE2ERuntimeEnv().E2E_BASE_URL;
  const path = (pathname: string) => localizedPathname({ pathname, locale: DEFAULT_LOCALE });

  try {
    await recorder.step({ label: "Sign in", kind: "operation", run: async () => {
      await page.goto(new URL(`/sign-in?redirect=${encodeURIComponent(path("/dashboard"))}`, base).toString());
      await fillHydratedField({ field: page.getByPlaceholder(AUTH_COPY.Common.emailPlaceholder, { exact: true }), value: SEEDED_MEMBER_EMAIL });
      await fillHydratedField({ field: page.getByPlaceholder(AUTH_COPY.Common.passwordPlaceholder, { exact: true }), value: SEEDED_USER_PASSWORD });
      await clickHydratedLocator(page.getByRole("button", { name: AUTH_COPY.SignIn.signInWithPassword, exact: true }));
      await page.waitForURL((url) => url.pathname === path("/dashboard"));
      await page.getByRole("heading", { level: 1 }).first().waitFor();
    } });

    await recorder.step({ label: "Reload dashboard", kind: "navigate", run: async () => {
      requests.length = 0;
      await page.reload();
      await page.getByRole("heading", { level: 1 }).first().waitFor();
      await settleBrowserEffects(page);
      expect(sessionRequests(requests).length).toBe(1);
    } });

    if (isSharedWorkspaceCreationEnabled()) {
      await recorder.step({ label: "Open teams", kind: "click", run: async () => {
        requests.length = 0;
        await clickHydratedLocator(page.locator(`a[href="${path("/dashboard/teams")}"]`).first());
        await page.waitForURL((url) => url.pathname === path("/dashboard/teams"));
        await page.getByRole("heading", { name: DEFAULT_MESSAGES.Client.Dashboard.Teams.title, exact: true }).waitFor();
        await settleBrowserEffects(page);
        expect(sessionRequests(requests).length).toBe(0);
        expect(teamReadCounts({ requests, page })).toEqual({ teams: 1, invitations: 1 });
      } });
    }

    await recorder.step({ label: "Refocus page", kind: "operation", run: () => assertPassiveReuse({ page, requests }) });
  } finally {
    try {
      await saveBrowserRun(await recorder.stop());
    } finally {
      await context.close();
      await browser.close();
    }
  }
}, scaleE2ETimeout(60_000));

async function assertPassiveReuse({ page, requests }: { page: Page; requests: Request[] }): Promise<void> {
  requests.length = 0;
  const originalUrl = page.url();
  let releaseResponse: () => void = () => {};
  const responseGate = new Promise<void>((resolve) => {
    releaseResponse = resolve;
  });
  await page.route("**/api/get-session", async (route) => {
    const response = await route.fetch();
    await responseGate;
    await route.fulfill({ response });
  });

  try {
    const pending = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/get-session");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await pending;
    await page.evaluate(() => {
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    // Hold the real response across browser event scheduling so both passive events see it pending.
    await settleBrowserEffects(page);
    expect(sessionRequests(requests).length).toBe(1);
    expect(teamReadCounts({ requests, page })).toEqual({ teams: 0, invitations: 0 });
    const finished = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/get-session");
    releaseResponse();
    const response = await finished;
    await response.finished();
    await settleBrowserEffects(page);
    expect(sessionRequests(requests).length).toBe(1);
    expect(teamReadCounts({ requests, page })).toEqual({ teams: 0, invitations: 0 });
    expect(page.url()).toBe(originalUrl);
    const currentPath = new URL(page.url()).pathname;
    expect(requests.filter((request) => {
      const url = new URL(request.url());
      return url.pathname === currentPath && url.searchParams.has("_rsc");
    }).length).toBe(0);
  } finally {
    releaseResponse();
    await page.unroute("**/api/get-session");
  }
}

async function saveBrowserRun(run: PrivateBrowserRun): Promise<void> {
  const directory = new URL("../../tmp/e2e/performance/", import.meta.url);
  const output = new URL("navigation-browser-private.json", directory);
  await mkdir(directory, { recursive: true });
  await writeFile(output, `${JSON.stringify(run, null, 2)}\n`, { mode: 0o600 });
  await chmod(output, 0o600);
}

function sessionRequests(requests: Request[]): Request[] {
  return requests.filter((request) => new URL(request.url()).pathname === "/api/get-session");
}

function teamReadCounts({ requests, page }: { requests: Request[]; page: Page }) {
  function count(operationId: string | undefined) {
    if (!operationId) {
      throw new Error("workspace_read_operation_id_missing");
    }
    const url = new URL(`${BROWSER_RPC_BASE_PATH}/${operationId}`, page.url()).href;
    return requests.filter((request) => request.method() === "POST" && request.url() === url
      && request.resourceType() === "fetch" && request.frame() === page.mainFrame()).length;
  }
  return {
    teams: count(teamContract.listTeams["~orpc"].route.operationId),
    invitations: count(workspaceBrowserContract.getPendingInvitationsForCurrentUser["~orpc"].route.operationId),
  };
}

async function settleBrowserEffects(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      // Include deferred bootstrap and passive event effects in the negative request window.
      setTimeout(resolve, 100);
    }));
  }));
}
