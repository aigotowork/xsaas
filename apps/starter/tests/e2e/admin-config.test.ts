/** @aiPurpose Cover real admin diagnostics, serialized-value absence and the legacy route without changing settings. */
import { assert, expect, test } from "vitest";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";

import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { adminConsoleReadsContract } from "@xsaas/saas-server/contracts/browser/admin-console-reads.ts";
import { adminConsoleConfigSchema } from "@xsaas/saas-server/modules/administration/schemas/console-read-views.ts";

import { clickAppRole, expectAppPathname, getAppCurrentUrl, expectAppRole, expectAppText, fetchAppPath, getAppCookie, getAppPage, navigateAppFrame } from "./app-frame";
import { SEEDED_ADMIN_EMAIL, SEEDED_MEMBER_EMAIL, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { scaleE2ETimeout } from "./e2e-environment.mjs";

const configRead = adminConsoleReadsContract.getAdminConfig["~orpc"];
const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));

test.each(ENABLED_LOCALES)("renders safe configuration diagnostics and redirects legacy bookmarks in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Admin.Config;
  const path = localizedPathname({ pathname: "/admin/config", locale });
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });

  await navigateAppFrame(path);
  await expectAppPathname(path);
  await expectAppRole("heading", copy.title, { exact: true });
  await expectAppRole("heading", copy.featuresTitle, { exact: true });
  await expectAppRole("group", copy.sections.label, { exact: true });
  await expectAppRole("radio", copy.switches.inherit, { exact: true });
  await expectAppRole("radio", copy.switches.on, { exact: true });
  await expectAppRole("radio", copy.switches.off, { exact: true });
  await expectAppRole("heading", copy.switches.historyTitle, { exact: true });
  await expectAppRole("table", copy.switches.historyTitle, { exact: true });
  await expectAppRole("columnheader", copy.switches.historyActor, { exact: true });
  await expectAppText(copy.noticeDescription, { exact: true });
  await expectAppText("FEATURE_BILLING_CHECKOUT_ENABLED", { exact: true });

  const page = getAppPage();
  assert(configRead.route.operationId);
  const configUrl = new URL(`${BROWSER_RPC_BASE_PATH}/${configRead.route.operationId}`, page.url()).href;
  const [configurationResponse] = await Promise.all([
    page.waitForResponse((response) => {
      const request = response.request();
      return request.url() === configUrl && request.method() === "POST" && request.resourceType() === "fetch"
        && request.frame() === page.mainFrame();
    }),
    clickAppRole("tab", copy.sections.integrations, { exact: true }),
  ]);
  const input: unknown = codec.deserialize(configurationResponse.request().postDataJSON());
  expect(input).toEqual({ includeOverrides: false });
  expect(adminConsoleConfigSchema.parse(input)).toEqual({ includeOverrides: false });
  expect(configurationResponse.status()).toBe(200);
  expect(configurationResponse.headers()["content-type"]?.split(";")[0].trim()).toBe("application/json");
  const configurationBody = await configurationResponse.text();
  expectNoConfigSecrets(configurationBody);
  const configuration: unknown = codec.deserialize(JSON.parse(configurationBody));
  const projection = JSON.stringify(configuration);
  assert(projection !== undefined);
  expectNoConfigSecrets(projection);
  expectSafeDiagnostics(configuration);
  await clickAppRole("button", copy.sections.integrations, { exact: true });
  await expectAppText(copy.sectionHelp.integrations, { exact: true });
  expect(new URL(getAppCurrentUrl()).searchParams.get("section")).toBe("integrations");
  await clickAppRole("tab", copy.sections.switches, { exact: true });
  await expectAppRole("heading", copy.featuresTitle, { exact: true });

  for (const section of ["integrations", "infrastructure", "setup"] as const) {
    await navigateAppFrame(`${path}?section=${section}`);
    await expectAppRole("group", copy.sections.label, { exact: true });
    await expectAppRole("tab", copy.sections[section], { exact: true });
    await clickAppRole("button", copy.sections[section], { exact: true });
    await expectAppText(copy.sectionHelp[section], { exact: true });
    await clickAppRole("heading", copy.title, { exact: true });
    const variable = section === "integrations" ? "GOOGLE_CLIENT_SECRET" : section === "setup" ? "SETUP_PROJECT" : "NEXT_PUBLIC_SITE_URL";
    await expectAppText(variable, { exact: true });
    await clickAppRole("button", copy.deploymentDetails, { exact: true });
    await expectAppText(copy.updateLocation, { exact: true });
    await expectAppText(copy.source, { exact: true });
  }

  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();
  for (const rsc of [false, true]) {
    const response = await fetchAppPath(`${path}?section=integrations`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${session}`, ...(rsc ? { RSC: "1" } : {}) },
    });
    expect(response.status).toBe(200);
    const body = await response.text();
    expectNoConfigSecrets(body);
  }

  await navigateAppFrame(localizedPathname({ pathname: "/admin/debug", locale }));
  await expectAppPathname(path);
  await expectAppRole("heading", copy.title, { exact: true });
}, scaleE2ETimeout(60_000));

test.each(["/admin/config", "/admin/debug"])("does not expose %s to an anonymous request", async (path) => {
  const response = await fetchAppPath(path, { redirect: "manual" });
  expect([302, 303, 307, 308]).toContain(response.status);
  expect(response.headers.get("location")).toBeTruthy();
  expect((await response.text()).includes("GOOGLE_CLIENT_SECRET")).toBe(false);
});

test("does not expose either diagnostics entry to a signed-in member", async () => {
  await signInWithPassword({ email: SEEDED_MEMBER_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();

  for (const path of ["/admin/config", "/admin/debug"]) {
    const response = await fetchAppPath(path, {
      redirect: "manual",
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${session}` },
    });
    expect([302, 303, 307, 308]).toContain(response.status);
    expect(response.headers.get("location")).toBeTruthy();
    expect((await response.text()).includes("GOOGLE_CLIENT_SECRET")).toBe(false);
  }
});

function expectSafeDiagnostics(value: unknown): void {
  assert(value !== null && typeof value === "object");
  expect("features" in value && value.features === null).toBe(true);
  expect("history" in value && Array.isArray(value.history) && value.history.length === 0).toBe(true);
  assert("diagnostics" in value && value.diagnostics !== null && typeof value.diagnostics === "object");
  const diagnostics = value.diagnostics;
  assert("variables" in diagnostics && Array.isArray(diagnostics.variables));
  const variables: readonly unknown[] = diagnostics.variables;
  expect(variables.some(isGoogleSecretDiagnostic)).toBe(true);
}

function isGoogleSecretDiagnostic(value: unknown): boolean {
  if (value === null || typeof value !== "object" || !("definition" in value)) {
    return false;
  }
  const definition = value.definition;
  if (definition === null || typeof definition !== "object" || !("name" in definition)) {
    return false;
  }
  return definition.name === "GOOGLE_CLIENT_SECRET" && "sensitive" in definition && definition.sensitive === true
    && "status" in value && ["configured", "missing", "invalid", "unset"].includes(String(value.status))
    && "issues" in value && Array.isArray(value.issues);
}

function expectNoConfigSecrets(body: string): void {
  expect(/processEnv|workerEnv|clientSecret|secretKey/.test(body)).toBe(false);
  expect(/\b(?:sk|rk)_(?:test|live)_[A-Za-z0-9]+|\bwhsec_[A-Za-z0-9]+/.test(body)).toBe(false);
  for (const key of ["GOOGLE_CLIENT_SECRET", "TURNSTILE_SECRET_KEY", "CLOUDFLARE_API_TOKEN", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) {
    const value = process.env[key]?.trim();
    if (value && value.length > 8) {
      expect(body.includes(value)).toBe(false);
    }
  }
}
