/** @aiPurpose Bind AUTH-07 to native WebAuthn enrollment, sign-in and removal with a Chromium authenticator. */
import { chromium, type Page, type Request, type Response } from "playwright";
import { expect, test } from "vitest";
import { clickHydratedLocator, fillHydratedField } from "./app-frame";
import { AUTH_COPY, createVerifiedUserInLocalD1, DEFAULT_MESSAGES, SEEDED_USER_PASSWORD } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

const SECURITY_COPY = DEFAULT_MESSAGES.Client.Settings.Security;
const BASE_URL = getE2ERuntimeEnv().E2E_BASE_URL;
const TIMEOUT_MS = scaleE2ETimeout(15_000);
const PASSKEY_DIAGNOSTIC_LIMIT = 24;
const PASSKEY_ENDPOINT_PREFIX = "/api/auth/passkey/";

test("AUTH-07: a verified account enrolls a real virtual Passkey, signs in and removes it while retaining password access", async () => {
  const email = `passkey-${crypto.randomUUID()}@example.com`;
  await createVerifiedUserInLocalD1({ email });
  const userId = await queryLocalD1({ sql: `select id from user where email = ${sqlStringLiteral(email)};` });
  const registrationCount = await queryLocalD1({
    sql: `select count(*) from promotion_registration where userId = ${sqlStringLiteral(userId)};`,
  });
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    page.setDefaultNavigationTimeout(TIMEOUT_MS);
    const cdp = await context.newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
      protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true,
      isUserVerified: true, automaticPresenceSimulation: true,
    } });

    await page.goto(new URL("/sign-in?redirect=%2Fsettings%2Fsecurity", BASE_URL).href);
    await fillHydratedField({ field: page.getByPlaceholder(AUTH_COPY.Common.emailPlaceholder), value: email });
    await fillHydratedField({ field: page.getByPlaceholder(AUTH_COPY.Common.passwordPlaceholder), value: SEEDED_USER_PASSWORD });
    await clickHydratedLocator(page.getByRole("button", { name: AUTH_COPY.SignIn.signInWithPassword, exact: true }));
    await page.waitForURL((url) => url.pathname === "/settings/security");
    const workspaceBefore = await queryLocalD1({
      sql: `select id from team where personalOwnerId = ${sqlStringLiteral(userId)};`,
    });
    expect(workspaceBefore.length).toBeGreaterThan(0);

    const enrolled = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/passkey/verify-registration");
    await clickHydratedLocator(page.getByRole("button", { name: SECURITY_COPY.registerButton, exact: true }));
    expect((await enrolled).status()).toBe(200);
    await expect.poll(() => queryLocalD1({
      sql: `select count(*) from passkey_credential where userId = ${sqlStringLiteral(userId)};`,
    }), { timeout: TIMEOUT_MS }).toBe("1");
    const enrolledCredentials = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
    expect(enrolledCredentials.credentials).toHaveLength(1);
    const counterBefore = enrolledCredentials.credentials[0].signCount;

    const signedOut = await context.request.post(new URL("/api/auth/sign-out", BASE_URL).href, {
      headers: { origin: new URL(BASE_URL).origin }, data: {},
    });
    expect(signedOut.status()).toBe(200);
    await page.goto(new URL("/sign-in?redirect=%2Fsettings%2Fsecurity", BASE_URL).href);
    const passkeyDiagnostics = observePasskeyDiagnostics(page);
    try {
      await clickHydratedLocator(page.getByRole("button", { name: AUTH_COPY.SignIn.signInWithPasskey, exact: true }));
      await page.waitForURL((url) => url.pathname === "/settings/security");
    } catch (error) {
      console.info("[passkey authentication diagnostics]", JSON.stringify(await passkeyDiagnostics.read()));
      throw error;
    } finally {
      passkeyDiagnostics.dispose();
    }
    const authenticatedCredentials = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
    expect(authenticatedCredentials.credentials[0].signCount).toBeGreaterThan(counterBefore);
    const session = await context.request.get(new URL("/api/auth/get-session", BASE_URL).href);
    expect(session.status()).toBe(200);
    expect(await session.json()).toMatchObject({ user: { id: userId } });
    expect(await queryLocalD1({
      sql: `select count(*) from promotion_registration where userId = ${sqlStringLiteral(userId)};`,
    })).toBe(registrationCount);
    expect(await queryLocalD1({
      sql: `select id from team where personalOwnerId = ${sqlStringLiteral(userId)};`,
    })).toBe(workspaceBefore);

    await clickHydratedLocator(page.getByRole("button", { name: SECURITY_COPY.deletePasskey, exact: true }));
    await clickHydratedLocator(page.getByRole("dialog").getByRole("button", { name: SECURITY_COPY.deletePasskey, exact: true }));
    await expect.poll(() => queryLocalD1({
      sql: `select count(*) from passkey_credential where userId = ${sqlStringLiteral(userId)};`,
    }), { timeout: TIMEOUT_MS }).toBe("0");
    const passwordLogin = await context.request.post(new URL("/api/auth/sign-in/email", BASE_URL).href, {
      headers: { origin: new URL(BASE_URL).origin }, data: { email, password: SEEDED_USER_PASSWORD },
    });
    expect(passwordLogin.status()).toBe(200);
    expect(await passwordLogin.json()).toMatchObject({ user: { id: userId } });
    await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
  } finally {
    await browser.close();
  }
}, scaleE2ETimeout(60_000));

function observePasskeyDiagnostics(page: Page) {
  const events: PasskeyDiagnosticEvent[] = [];
  const record = (event: PasskeyDiagnosticEvent) => {
    if (events.length === PASSKEY_DIAGNOSTIC_LIMIT) {
      events.shift();
    }
    events.push(event);
  };
  const request = (value: Request) => {
    const url = new URL(value.url());
    if (url.origin !== new URL(BASE_URL).origin || !url.pathname.startsWith(PASSKEY_ENDPOINT_PREFIX)) {
      return;
    }
    record({ event: "request", method: value.method(), path: url.pathname.slice(0, 160), resourceType: value.resourceType() });
  };
  const response = (value: Response) => {
    const url = new URL(value.url());
    if (url.origin === new URL(BASE_URL).origin && url.pathname.startsWith(PASSKEY_ENDPOINT_PREFIX)) {
      record({ event: "response", path: url.pathname.slice(0, 160), status: value.status() });
    }
  };
  const failed = (value: Request) => {
    const url = new URL(value.url());
    if (url.origin === new URL(BASE_URL).origin && url.pathname.startsWith(PASSKEY_ENDPOINT_PREFIX)) {
      const errorText = value.failure()?.errorText;
      record({ event: "requestfailed", path: url.pathname.slice(0, 160), errorCode: errorText?.match(/^net::ERR_[A-Z_]+$/u)?.[0] ?? "request_failed" });
    }
  };
  const pageError = (error: Error) => record({ event: "pageerror", errorName: /^(?:TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError|AggregateError|Error)$/u.test(error.name) ? error.name : "other" });
  const consoleError = (message: { type(): string }) => {
    if (message.type() === "error") {
      record({ event: "console.error" });
    }
  };
  page.on("request", request);
  page.on("response", response);
  page.on("requestfailed", failed);
  page.on("pageerror", pageError);
  page.on("console", consoleError);
  return {
    async read() {
      const state = await page.evaluate((copy) => {
        const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("button"));
        const button = buttons.find((element) => [copy.idle, copy.busy].includes(element.textContent?.trim() ?? ""));
        const notifications = Array.from(document.querySelectorAll('[role="alert"], [data-sonner-toast], [aria-live]'));
        return {
          path: location.pathname === "/settings/security" ? "security" : location.pathname.endsWith("/sign-in") ? "sign-in" : "other",
          buttonPresent: Boolean(button),
          buttonDisabled: button?.disabled ?? null,
          buttonPhase: button?.textContent?.trim() === copy.busy ? "authenticating" : button ? "idle" : "absent",
          toastStates: Object.entries(copy.notifications).filter(([, text]) => notifications.some((element) => element.textContent?.trim() === text)).map(([identity]) => identity),
        };
      }, {
        idle: AUTH_COPY.SignIn.signInWithPasskey, busy: AUTH_COPY.SignIn.authenticatingPasskey,
        notifications: { passkeyError: AUTH_COPY.SignIn.toastPasskeyAuthError, suspended: AUTH_COPY.SignIn.errorAccountSuspended, success: AUTH_COPY.SignIn.toastAuthSuccess },
      }).catch(() => ({ available: false }));
      return { events, state };
    },
    dispose() {
      page.off("request", request);
      page.off("response", response);
      page.off("requestfailed", failed);
      page.off("pageerror", pageError);
      page.off("console", consoleError);
    },
  };
}

interface PasskeyDiagnosticEvent {
  event: "request" | "response" | "requestfailed" | "pageerror" | "console.error";
  method?: string;
  path?: string;
  resourceType?: string;
  status?: number;
  errorCode?: string;
  errorName?: string;
}
