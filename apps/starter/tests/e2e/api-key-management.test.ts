/** @aiPurpose Exercise real API Key browser actions, durable state and REST/MCP admission together. */
import { realpath } from "node:fs/promises";
import { afterAll, afterEach, beforeAll, expect, test, type TestContext } from "vitest";
import { chromium, type APIResponse, type Browser, type BrowserContext, type ConsoleMessage, type Frame, type Locator, type Page, type Request, type Route } from "playwright";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import type { Schema } from "@orpc/contract";

import { clickHydratedLocator, getAppCookie } from "./app-frame";
import { createVerifiedUserInLocalD1, DEFAULT_MESSAGES, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { createOwnerAndTeam } from "./team-helpers";
import { API_KEY_EXPIRY_DAY_OPTIONS, ADMIN_API_DOCS_PATH, API_V1_BASE_PATH, AUTH_SESSION_PRESENT_COOKIE_NAME, MCP_PATH, SESSION_COOKIE_NAME, SETTINGS_API_MCP_PATH } from "../../config/constants";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, type Locale } from "../../config/i18n/config";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { API_SCOPE_NAMES, apiScopeAction, apiScopeResource, isAccountOnlyScope, type ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { isSharedWorkspaceCreationEnabled } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { API_KEY_PREFIXES, formatApiKeyHint, generateApiKey, looksLikeApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { escapeRegExp } from "@xsaas/saas-server/runtime/utils/escape-regexp.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { apiKeyContract } from "@xsaas/saas-server/contracts/public/api-keys.ts";
import { accountContract } from "@xsaas/saas-server/contracts/browser/account.ts";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { adminConsoleReadsContract } from "@xsaas/saas-server/contracts/browser/admin-console-reads.ts";
import { createAdminApiKeySchema, revokeAdminApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-api-key.schema.ts";
import { createApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/api-key.schema.ts";

const rpcCodec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
const publicCreateApiKeyOperation = apiKeyContract.createApiKey["~orpc"];
const publicGetApiKeysOperation = accountContract.getApiKeys["~orpc"];
const publicRevokeApiKeyOperation = apiKeyContract.revokeApiKey["~orpc"];
const internalCreateApiKeyOperation = administrationContract.createAdminApiKey["~orpc"];
const internalGetApiAccessOperation = adminConsoleReadsContract.getAdminApiAccess["~orpc"];
const internalRevokeApiKeyOperation = administrationContract.revokeAdminApiKey["~orpc"];

const baseURL = getE2ERuntimeEnv().E2E_BASE_URL;
const timeout = scaleE2ETimeout(8_000);
const journeyTimeout = scaleE2ETimeout(90_000);
const narrowViewport = { width: 390, height: 844 };
const captureViewports = { desktop: { width: 1440, height: 1000 }, narrow: narrowViewport };
const screenshotDirectory = `tmp/e2e/api-key-management/${new Date().toISOString().replaceAll(":", "-")}`;
const readFailureTable = "api_key_ui_read_failure_fixture";
const expectedDeploymentDefault = process.env.API_KEY_EXPECT_DEPLOYMENT_DEFAULT;
const draftDiagnosticLimit = 24;
const draftDiagnosticTextLimit = 400;
const copy = DEFAULT_MESSAGES.Client.Settings.ApiKeys;
const switchCopy = DEFAULT_MESSAGES.Client.Admin.Config.switches;
const contexts: BrowserContext[] = [];
const fixtureEmails = new WeakMap<Page, string>();
let browser: Browser;

beforeAll(async () => {
  console.info(`API Key screenshot directory: ${screenshotDirectory}`);
  browser = await chromium.launch({ headless: true });
});
afterEach(async () => {
  for (const context of contexts.splice(0)) {
    await context.close();
  }
});
afterAll(async () => {
  await browser?.close();
});

test("account actions replace grants immediately and revoke a secret on REST and MCP", async (context) => {
  const page = await accountPage();
  await requireEnabled({ page, context });
  const name = `Account integration ${crypto.randomUUID()}`;
  await captureSurface({ page, surface: "resource-draft", prepare: async () => {
    await openDraft({ page, name });
    const draft = page.getByRole("dialog", { name: copy.createDialogTitle, exact: true });
    await setGrant({ dialog: draft, scope: "teams:write", checked: true });
    return draft;
  } });
  const { key, secret } = await submitDraft({ page, name });
  expect(key.teamId).toBeNull();
  expect(key.expiresAt).toBeGreaterThan(Math.floor(Date.now() / 1_000));
  const row = keyRow({ page, name });
  await row.getByText(formatApiKeyHint(key), { exact: true }).waitFor({ state: "visible", timeout });
  await captureSurface({ page, surface: "account-ledger", prepare: async () => row });
  expect(await request({ page, secret, path: "/teams" }).then((response) => response.status())).toBe(403);
  const before = await mcp({ page, secret, method: "tools/list" });
  expect(before.result?.tools?.map((tool) => tool.name)).not.toContain("listTeams");

  await clickHydratedLocator(row.getByRole("button", { name: copy.editScopes, exact: true }));
  const dialog = page.getByRole("dialog", { name: copy.editScopesDialogTitle, exact: true });
  await setGrant({ dialog, scope: "teams:write", checked: false });
  await setGrant({ dialog, scope: "teams:read", checked: true });
  await clickHydratedLocator(dialog.getByRole("button", { name: copy.saveScopes, exact: true }));
  await dialog.waitFor({ state: "hidden", timeout });
  expect((await readKey(name)).scopes).toEqual(["teams:read"]);
  const credential = await request({ page, secret, path: "/credential" });
  expect(credential.status()).toBe(200);
  expect(await credential.json()).toMatchObject({ audience: "personal", team: null, scopes: ["teams:read"] });
  expect(await request({ page, secret, path: "/teams" }).then((response) => response.status())).toBe(200);
  const after = await mcp({ page, secret, method: "tools/list" });
  expect(after.result?.tools?.map((tool) => tool.name)).toContain("listTeams");
  expect(after.result?.tools?.map((tool) => tool.name)).not.toContain("createTeam");
  const introspected = await mcp({ page, secret, method: "tools/call", params: { name: "getCredential", arguments: {} } });
  expect(introspected.result?.isError).not.toBe(true);
  expect(JSON.parse(introspected.result!.content![0].text)).toEqual(await credential.json());

  await revokeKey({ page, name });
  expect(await request({ page, secret, path: "/credential" }).then((response) => response.status())).toBe(401);
  expect((await rawMcp({ page, secret, method: "tools/list" })).status()).toBe(401);
  expect(await queryLocalD1({ sql: `select count(*) from api_key where id=${sqlStringLiteral(key.id)}` })).toBe("0");
  const events = JSON.parse(await queryLocalD1({ sql: `select json_group_array(event) from api_key_event where keyId=${sqlStringLiteral(key.id)}` })) as string[];
  expect(events).toEqual(expect.arrayContaining(["created", "scopes-updated", "revoked"]));
  expect(await queryLocalD1({ sql: `select keyName || '|' || keyPrefix || '|' || last4 from api_key_event where keyId=${sqlStringLiteral(key.id)} and event='revoked'` })).toBe(`${name}|${key.keyPrefix}|${key.last4}`);
}, journeyTimeout);

test("team grants keep their fixed audience and a loaded editor rechecks management permission", async (context) => {
  if (!isSharedWorkspaceCreationEnabled()) {
    context.skip();
  }
  const team = await createOwnerAndTeam({ label: "api-keys" });
  const page = await pageFromSignedInFrame(team.teamPathname);
  await requireEnabled({ page, context });
  const name = `Team integration ${crypto.randomUUID()}`;
  await openDraft({ page, name });
  const draft = page.getByRole("dialog", { name: copy.createDialogTitle, exact: true });
  const translate = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Settings.ApiKeys" });
  await draft.getByText(translate("teamContext", { team: team.teamName }), { exact: true }).waitFor({ state: "visible", timeout });
  for (const scope of API_SCOPE_NAMES.filter(isAccountOnlyScope)) {
    expect(await draft.getByRole("checkbox", { name: await grantName({ scope }), exact: true }).count()).toBe(0);
  }
  await setGrant({ dialog: draft, scope: "teams:read", checked: true });
  const { key, secret } = await submitDraft({ page, name });
  expect(key.teamId).toBe(team.teamId);
  expect(key.userId).toBe(team.ownerId);
  await captureSurface({ page, surface: "team-ledger", prepare: async () => keyRow({ page, name }) });
  const credential = await request({ page, secret, path: "/credential" });
  expect(await credential.json()).toMatchObject({ audience: "team", team: { id: team.teamId }, scopes: ["teams:read"] });
  expect(await request({ page, secret, path: `/teams/${team.teamId}` }).then((response) => response.status())).toBe(200);
  const outside = `/teams/team_${crypto.randomUUID()}`;
  expect(await request({ page, secret, path: outside }).then((response) => response.status())).toBe(403);
  const denied = await mcp({ page, secret, method: "tools/call", params: { name: "getTeam", arguments: { teamId: outside.split("/").at(-1) } } });
  expect(denied.result?.isError).toBe(true);
  const tools = await mcp({ page, secret, method: "tools/list" });
  expect(tools.result?.tools?.map((tool) => tool.name)).not.toContain("createApiKey");

  const admin = await accountPage({ role: "admin", path: `/admin/api-keys?teamId=${encodeURIComponent(team.teamId)}&userId=${encodeURIComponent(team.ownerId)}` });
  const customerRow = admin.getByRole("row").filter({ has: admin.getByRole("button", { name, exact: true }) });
  await customerRow.getByRole("link", { name: team.teamName, exact: true }).waitFor({ state: "visible", timeout });
  await customerRow.getByRole("link", { name: team.ownerEmail, exact: true }).waitFor({ state: "visible", timeout });

  await clickHydratedLocator(keyRow({ page, name }).getByRole("button", { name: copy.editScopes, exact: true }));
  const editor = page.getByRole("dialog", { name: copy.editScopesDialogTitle, exact: true });
  await setGrant({ dialog: editor, scope: "teams:write", checked: true });
  try {
    await queryLocalD1({ sql: `update team_membership set roleId=${sqlStringLiteral(SYSTEM_ROLES_ENUM.MEMBER)} where teamId=${sqlStringLiteral(team.teamId)} and userId=${sqlStringLiteral(team.ownerId)}` });
    await clickHydratedLocator(editor.getByRole("button", { name: copy.saveScopes, exact: true }));
    await editor.getByRole("alert").waitFor({ state: "visible", timeout });
    expect(await editor.getByRole("checkbox", { name: await grantName({ scope: "teams:write" }), exact: true }).isChecked()).toBe(true);
    expect((await readKey(name)).scopes).toEqual(["teams:read"]);
    await clickHydratedLocator(editor.getByRole("button", { name: DEFAULT_MESSAGES.Client.Common.cancel, exact: true }));
    await clickHydratedLocator(keyRow({ page, name }).getByRole("button", { name: copy.revoke, exact: true }));
    const confirmation = page.getByRole("dialog", { name: copy.revokeConfirmTitle, exact: true });
    await clickHydratedLocator(confirmation.getByRole("button", { name: copy.revoke, exact: true }));
    await confirmation.getByRole("alert").waitFor({ state: "visible", timeout });
    expect((await readKey(name)).id).toBe(key.id);
  } finally {
    await queryLocalD1({ sql: `update team_membership set roleId=${sqlStringLiteral(SYSTEM_ROLES_ENUM.OWNER)} where teamId=${sqlStringLiteral(team.teamId)} and userId=${sqlStringLiteral(team.ownerId)}` });
  }
  await page.reload();
  await revokeKey({ page, name });
  await page.goto(SETTINGS_API_MCP_PATH);
  expect(await keyRow({ page, name }).count()).toBe(0);
}, journeyTimeout);

test("a lost committed creation response preserves the draft and recovers through list and revoke", async (context) => {
  const page = await accountPage();
  await requireEnabled({ page, context });
  const name = `Lost delivery ${crypto.randomUUID()}`;
  await openDraft({ page, name });
  const draft = page.getByRole("dialog", { name: copy.createDialogTitle, exact: true });
  await setGrant({ dialog: draft, scope: "teams:read", checked: true });
  const expiresInDays = await selectAccountKeyExpiry({ page, draft });
  const publicCreateUrl = browserRpcUrl({ page, operation: publicCreateApiKeyOperation });
  const publicGetUrl = browserRpcUrl({ page, operation: publicGetApiKeysOperation });
  const publicRevokeUrl = browserRpcUrl({ page, operation: publicRevokeApiKeyOperation });
  let dropped = false;
  let createSubmissions = 0;
  let listReads = 0;
  let revokeSubmissions = 0;
  // Forward the real mutation, validate its native receipt, then lose only its response; no action or service is mocked.
  await installOwnedKeyRoute({ page, handle: async (route) => {
    const outgoing = route.request();
    if (isBrowserRpcRequest({ request: outgoing, page, url: publicCreateUrl })) {
      createSubmissions += 1;
      const input = parseBrowserRpcInput({ operation: publicCreateApiKeyOperation, body: outgoing.postDataJSON(), label: "public API Key creation" });
      expect(createApiKeyInput(input)).toStrictEqual({ name, scopes: ["teams:read"], teamId: undefined, expiresInDays });
      if (dropped) {
        await route.abort("failed");
        return;
      }
      const response = await route.fetch();
      const receipt = await readBrowserRpcSuccess({ response, operation: publicCreateApiKeyOperation, label: "public API Key creation" });
      const receiptId = assertCreatedApiKeyReceipt({ value: receipt, name, scope: "teams:read" });
      expect((await readKey(name)).id).toBe(receiptId);
      expect(await queryLocalD1({ sql: `select count(*) from api_key where name=${sqlStringLiteral(name)}` })).toBe("1");
      expect(await queryLocalD1({ sql: `select count(*) from api_key_event where keyName=${sqlStringLiteral(name)} and event='created'` })).toBe("1");
      dropped = true;
      await route.abort("failed");
      return;
    }
    if (isBrowserRpcRequest({ request: outgoing, page, url: publicGetUrl })) {
      listReads += 1;
      expect(parseBrowserRpcInput({ operation: publicGetApiKeysOperation, body: outgoing.postDataJSON(), label: "public API Key list" })).toBeUndefined();
      const response = await route.fetch();
      const value = await readBrowserRpcSuccess({ response, operation: publicGetApiKeysOperation, label: "public API Key list" });
      expect(value).toMatchObject({ apiKeys: expect.any(Array), featureState: expect.any(String) });
      await route.fulfill({ response });
      return;
    }
    if (isBrowserRpcRequest({ request: outgoing, page, url: publicRevokeUrl })) {
      revokeSubmissions += 1;
      const input = parseBrowserRpcInput({ operation: publicRevokeApiKeyOperation, body: outgoing.postDataJSON(), label: "public API Key revoke" });
      expect(input).toMatchObject({ params: { keyId: expect.any(String) } });
      const response = await route.fetch();
      expect(await readBrowserRpcSuccess({ response, operation: publicRevokeApiKeyOperation, label: "public API Key revoke" })).toEqual({ success: true });
      await route.fulfill({ response });
      return;
    }
    await route.continue();
  } });
  try {
    await clickHydratedLocator(draft.getByRole("button", { name: copy.createButton, exact: true }));
    await waitForOwnedKeyRoute({ page, waiting: draft.getByText(copy.lostSecretRecovery, { exact: true }).waitFor({ state: "visible", timeout }) });
    expect(dropped).toBe(true);
    expect(createSubmissions).toBe(1);
    expect(await page.getByRole("dialog", { name: copy.secretTitle, exact: true }).count()).toBe(0);
    expect(await draft.getByLabel(copy.nameLabel, { exact: true }).inputValue()).toBe(name);
    expect((await readKey(name)).name).toBe(name);
    await page.reload();
    await keyRow({ page, name }).waitFor({ state: "visible", timeout });
    expect(listReads).toBeGreaterThan(0);
    expect(await page.getByRole("dialog", { name: copy.secretTitle, exact: true }).count()).toBe(0);
    await revokeKey({ page, name });
    expect(revokeSubmissions).toBe(1);
    expect(createSubmissions).toBe(1);
  } finally {
    await finishOwnedKeyRoutes(page);
  }
}, journeyTimeout);

test("AK-U01 refresh network failure preserves committed secret delivery and reload returns only a mask", async (context) => {
  const page = await accountPage();
  await requireEnabled({ page, context });
  const name = `Refresh failure delivery ${crypto.randomUUID()}`;
  await openDraft({ page, name });
  const draft = page.getByRole("dialog", { name: copy.createDialogTitle, exact: true });
  await setGrant({ dialog: draft, scope: "teams:read", checked: true });
  const expiresInDays = await selectAccountKeyExpiry({ page, draft });
  let refreshFailed = false;
  let refreshFailureObserved = false;
  let acknowledged = false;
  let refreshedBeforeAcknowledgment = false;
  let submissions = 0;
  let deliveredSecret = "";
  const publicCreateUrl = browserRpcUrl({ page, operation: publicCreateApiKeyOperation });
  const publicReadUrl = browserRpcUrl({ page, operation: publicGetApiKeysOperation });
  const observeRefreshFailure = (outgoing: Request) => {
    if (isBrowserRpcRequest({ request: outgoing, page, url: publicReadUrl })) {
      refreshFailureObserved = true;
    }
  };
  page.on("requestfailed", observeRefreshFailure);
  // Consume the real upstream metadata receipt, then drop only its delivery after acknowledgment.
  await installOwnedKeyRoute({ page, handle: async (route) => {
    const outgoing = route.request();
    if (isBrowserRpcRequest({ request: outgoing, page, url: publicCreateUrl })) {
      submissions += 1;
      const input = parseBrowserRpcInput({ operation: publicCreateApiKeyOperation, body: outgoing.postDataJSON(), label: "public API Key creation" });
      expect(createApiKeyInput(input)).toStrictEqual({ name, scopes: ["teams:read"], teamId: undefined, expiresInDays });
      const response = await route.fetch();
      const receipt = await readBrowserRpcSuccess({ response, operation: publicCreateApiKeyOperation, label: "public API Key creation" });
      const receiptId = assertCreatedApiKeyReceipt({ value: receipt, name, scope: "teams:read" });
      expect((await readKey(name)).id).toBe(receiptId);
      await route.fulfill({ response });
      return;
    }
    if (isBrowserRpcRequest({ request: outgoing, page, url: publicReadUrl })) {
      refreshedBeforeAcknowledgment ||= !acknowledged;
      expect(parseBrowserRpcInput({ operation: publicGetApiKeysOperation, body: outgoing.postDataJSON(), label: "public API Key list" })).toBeUndefined();
      if (!refreshFailed && acknowledged) {
        const response = await route.fetch();
        const receipt = await readBrowserRpcSuccess({ response, operation: publicGetApiKeysOperation, label: "public API Key list" });
        assertPublicApiKeysReceipt({ value: receipt, name });
        refreshFailed = true;
        await route.abort("failed");
        return;
      }
    }
    await route.continue();
  } });
  const delivery = page.getByRole("dialog", { name: copy.secretTitle, exact: true });
  try {
    await clickHydratedLocator(draft.getByRole("button", { name: copy.createButton, exact: true }));
    await waitForOwnedKeyRoute({ page, waiting: delivery.waitFor({ state: "visible", timeout }) });
    deliveredSecret = (await delivery.locator("code").allTextContents()).map((value) => value.trim()).find(looksLikeApiKey) ?? "";
    if (!deliveredSecret) {
      throw new Error("Expected committed one-time secret delivery before the refresh failure.");
    }
    await delivery.getByRole("button", { name: copy.secretDone, exact: true }).waitFor({ state: "visible", timeout });
    expect(await delivery.locator("code").allTextContents().then((entries) => entries.some((entry) => entry.includes(deliveredSecret)))).toBe(true);
    expect(await page.getByText(copy.toastCreateError, { exact: true }).count()).toBe(0);
    expect(submissions).toBe(1);
    expect(await queryLocalD1({ sql: `select count(*) from api_key where name=${sqlStringLiteral(name)}` })).toBe("1");
    expect(await queryLocalD1({ sql: `select count(*) from api_key_event where keyName=${sqlStringLiteral(name)} and event='created'` })).toBe("1");
    expect(refreshFailed).toBe(false);
    acknowledged = true;
    await clickHydratedLocator(delivery.getByRole("button", { name: copy.secretDone, exact: true }));
    await expect.poll(() => refreshFailed, { timeout }).toBe(true);
    await expect.poll(() => refreshFailureObserved, { timeout }).toBe(true);
    expect(refreshedBeforeAcknowledgment).toBe(false);
    await delivery.waitFor({ state: "hidden", timeout });
    await keyRow({ page, name }).waitFor({ state: "visible", timeout });
    expect(await page.getByText(copy.toastCreateError, { exact: true }).count()).toBe(0);
    expect(submissions).toBe(1);
  } finally {
    page.off("requestfailed", observeRefreshFailure);
    await finishOwnedKeyRoutes(page);
  }
  await page.reload();
  const row = keyRow({ page, name });
  await row.getByText(formatApiKeyHint(await readKey(name)), { exact: true }).waitFor({ state: "visible", timeout });
  expect(await page.locator("body").innerText().then((text) => text.includes(deliveredSecret))).toBe(false);
  expect(await page.getByRole("dialog", { name: copy.secretTitle, exact: true }).count()).toBe(0);
  expect(await queryLocalD1({ sql: `select count(*) from api_key where name=${sqlStringLiteral(name)}` })).toBe("1");
  expect(await queryLocalD1({ sql: `select count(*) from api_key_event where keyName=${sqlStringLiteral(name)} and event='created'` })).toBe("1");
  await revokeKey({ page, name });
}, journeyTimeout);

// This fixture temporarily enables issuance only in the controller's isolated global window.
test.skipIf(process.env.API_KEY_GLOBAL_ACCEPTANCE !== "1")("AK-U01 internal creation retains its secret until saved through a refresh network failure", async () => {
  const page = await accountPage({ role: "admin", path: "/admin/config" });
  const original = await selectedOverride(featureRegion(page));
  const internal = DEFAULT_MESSAGES.Client.Admin.Operations.Api;
  const name = `Internal refresh delivery ${crypto.randomUUID()}`;
  const failures: Error[] = [];
  let phase = "enable runtime fixture";
  let observeRefreshFailure: ((outgoing: Request) => void) | undefined;
  try {
    await saveOverride({ page, choice: "on", reason: `Enable internal secret delivery fixture ${name}` });
    phase = "open internal creation";
    await page.goto(ADMIN_API_DOCS_PATH);
    await clickHydratedLocator(page.getByRole("button", { name: internal.createTrigger, exact: true }));
    const draft = page.getByRole("dialog", { name: internal.createTitle, exact: true });
    await fillField({ field: draft.getByRole("textbox", { name: internal.name, exact: true }), value: name });
    const readScope = draft.getByRole("checkbox", { name: "admin:read" });
    await clickHydratedLocator(readScope);
    await expect.poll(() => readScope.isChecked(), { timeout }).toBe(true);
    let acknowledged = false;
    let refreshedBeforeAcknowledgment = false;
    let refreshFailed = false;
    let refreshFailureObserved = false;
    let submissions = 0;
    let deliveredSecret = "";
    const internalCreateUrl = browserRpcUrl({ page, operation: internalCreateApiKeyOperation });
    const internalReadUrl = browserRpcUrl({ page, operation: internalGetApiAccessOperation });
    const internalRevokeUrl = browserRpcUrl({ page, operation: internalRevokeApiKeyOperation });
    observeRefreshFailure = (outgoing: Request) => {
      if (isBrowserRpcRequest({ request: outgoing, page, url: internalReadUrl })) {
        refreshFailureObserved = true;
      }
    };
    page.on("requestfailed", observeRefreshFailure);
    // Fault only the real internal metadata refresh after its upstream success, leaving creation, D1 and delivery untouched.
    await installOwnedKeyRoute({ page, handle: async (route) => {
      const outgoing = route.request();
      if (isBrowserRpcRequest({ request: outgoing, page, url: internalCreateUrl })) {
        submissions += 1;
        const input = parseBrowserRpcInput({ operation: internalCreateApiKeyOperation, body: outgoing.postDataJSON(), label: "internal API Key creation" });
        expect(createAdminApiKeySchema.safeParse(input).success).toBe(true);
        expect(input).toMatchObject({ name, scopes: ["admin:read"] });
        const response = await route.fetch();
        const receipt = await readBrowserRpcSuccess({ response, operation: internalCreateApiKeyOperation, label: "internal API Key creation" });
        const receiptId = assertCreatedApiKeyReceipt({ value: receipt, name, scope: "admin:read" });
        expect((await readKey(name)).id).toBe(receiptId);
        await route.fulfill({ response });
        return;
      }
      if (isBrowserRpcRequest({ request: outgoing, page, url: internalReadUrl })) {
        refreshedBeforeAcknowledgment ||= !acknowledged;
        expect(parseBrowserRpcInput({ operation: internalGetApiAccessOperation, body: outgoing.postDataJSON(), label: "internal API access read" })).toBeUndefined();
        if (!refreshFailed && acknowledged) {
          const response = await route.fetch();
          const value = await readBrowserRpcSuccess({ response, operation: internalGetApiAccessOperation, label: "internal API access read" });
          assertAdminApiAccessReceipt({ value, name });
          refreshFailed = true;
          await route.abort("failed");
          return;
        }
        await route.continue();
        return;
      }
      if (isBrowserRpcRequest({ request: outgoing, page, url: internalRevokeUrl })) {
        const input = parseBrowserRpcInput({ operation: internalRevokeApiKeyOperation, body: outgoing.postDataJSON(), label: "internal API Key revoke" });
        expect(revokeAdminApiKeySchema.safeParse(input).success).toBe(true);
        const response = await route.fetch();
        const value = await readBrowserRpcSuccess({ response, operation: internalRevokeApiKeyOperation, label: "internal API Key revoke" });
        expect(value).toMatchObject({ keyId: expect.any(String) });
        await route.fulfill({ response });
        return;
      }
      await route.continue();
    } });
    const delivery = page.getByRole("dialog", { name: internal.secretTitle, exact: true });
    const row = page.getByRole("row", { name: new RegExp(`^${escapeRegExp(name)} `) });
    phase = "create and receive internal secret";
    await clickHydratedLocator(draft.getByRole("button", { name: internal.createKey, exact: true }));
    await waitForOwnedKeyRoute({ page, waiting: delivery.waitFor({ state: "visible", timeout }) });
    deliveredSecret = (await delivery.getByLabel(internal.secretTitle, { exact: true }).innerText()).trim();
    if (!looksLikeApiKey(deliveredSecret)) {
      throw new Error("Expected committed internal one-time secret delivery.");
    }
    expect(await delivery.getByLabel(internal.secretTitle, { exact: true }).count()).toBe(1);
    expect(page.url().includes(deliveredSecret)).toBe(false);
    expect(await page.evaluate((value) => [...Object.values(localStorage), ...Object.values(sessionStorage)].some((entry) => entry.includes(value)), deliveredSecret)).toBe(false);
    phase = "retain unsaved internal secret through Escape";
    await page.keyboard.press("Escape");
    await delivery.getByRole("button", { name: internal.done, exact: true }).waitFor({ state: "visible", timeout });
    expect(await delivery.getByLabel(internal.secretTitle, { exact: true }).innerText().then((text) => text.trim() === deliveredSecret)).toBe(true);
    expect(await page.getByText(internal.createError, { exact: true }).count()).toBe(0);
    phase = "verify one committed creation before acknowledgment";
    const beforeAcknowledgment = JSON.parse(await queryLocalD1({ sql: `select json_object('keys',(select count(*) from api_key where name=${sqlStringLiteral(name)}),'createdEvents',(select count(*) from api_key_event where keyName=${sqlStringLiteral(name)} and event='created'))` })) as { keys: number; createdEvents: number };
    expect(beforeAcknowledgment).toEqual({ keys: 1, createdEvents: 1 });
    expect(submissions).toBe(1);
    expect(await queryLocalD1({ sql: `select scopes from api_key where name=${sqlStringLiteral(name)}` })).toBe('["admin:read"]');
    expect(refreshFailed).toBe(false);
    phase = "acknowledge saving and fault metadata refresh";
    acknowledged = true;
    await clickHydratedLocator(delivery.getByRole("button", { name: internal.done, exact: true }));
    await expect.poll(() => refreshFailed, { timeout }).toBe(true);
    await expect.poll(() => refreshFailureObserved, { timeout }).toBe(true);
    expect(refreshedBeforeAcknowledgment).toBe(false);
    await delivery.waitFor({ state: "hidden", timeout });
    await row.waitFor({ state: "visible", timeout });
    const afterAcknowledgment = JSON.parse(await queryLocalD1({ sql: `select json_object('keys',(select count(*) from api_key where name=${sqlStringLiteral(name)}),'createdEvents',(select count(*) from api_key_event where keyName=${sqlStringLiteral(name)} and event='created'))` })) as { keys: number; createdEvents: number };
    expect(afterAcknowledgment).toEqual({ keys: 1, createdEvents: 1 });
    expect(submissions).toBe(1);
    expect(await page.getByText(internal.createError, { exact: true }).count()).toBe(0);
    phase = "reload masked internal metadata";
    await page.reload();
    await row.getByText(formatApiKeyHint(await readKey(name)), { exact: true }).waitFor({ state: "visible", timeout });
    expect(await page.locator("body").innerText().then((text) => text.includes(deliveredSecret))).toBe(false);
    expect(await delivery.count()).toBe(0);
    expect(await queryLocalD1({ sql: `select count(*) from api_key where name=${sqlStringLiteral(name)}` })).toBe("1");
    expect(await queryLocalD1({ sql: `select count(*) from api_key_event where keyName=${sqlStringLiteral(name)} and event='created'` })).toBe("1");
  } catch (error) {
    failures.push(apiKeyJourneyFailure({ phase, error }));
  } finally {
    if (observeRefreshFailure) {
      page.off("requestfailed", observeRefreshFailure);
    }
    try {
      if (await queryLocalD1({ sql: `select count(*) from api_key where name=${sqlStringLiteral(name)}` }) !== "0") {
        await page.goto(ADMIN_API_DOCS_PATH);
        const row = page.getByRole("row", { name: new RegExp(`^${escapeRegExp(name)} `) });
        await row.waitFor({ state: "visible", timeout });
        const revokeButton = row.getByRole("button", { name: internal.revoke, exact: true });
        await expect.poll(() => revokeButton.isEnabled(), { timeout }).toBe(true);
        await clickHydratedLocator(revokeButton);
        const revoke = page.getByRole("dialog", { name: internal.revokeTitle, exact: true });
        await clickHydratedLocator(revoke.getByRole("button", { name: internal.revoke, exact: true }));
        await revoke.waitFor({ state: "hidden", timeout });
        await row.waitFor({ state: "hidden", timeout });
        expect(await queryLocalD1({ sql: `select count(*) from api_key where name=${sqlStringLiteral(name)}` })).toBe("0");
      }
    } catch (error) {
      failures.push(apiKeyJourneyFailure({ phase: "revoke internal fixture key", error }));
    }
    try {
      await page.goto("/admin/config");
      await saveOverride({ page, choice: original, reason: `Restore internal secret delivery fixture ${name}` });
      expect(await selectedOverride(featureRegion(page))).toBe(original);
    } catch (error) {
      failures.push(apiKeyJourneyFailure({ phase: "restore runtime override", error }));
    }
    try {
      await finishOwnedKeyRoutes(page);
    } catch (error) {
      failures.push(apiKeyJourneyFailure({ phase: "remove refresh fault", error }));
    }
  }
  if (failures.length > 0) {
    throw new AggregateError(failures, `Internal Key delivery or cleanup failed:\n${failures.map((failure) => failure.message).join("\n\n")}`);
  }
}, journeyTimeout);

test("an expired credential stops both transports and leaves the active browser list", async (context) => {
  const page = await accountPage();
  await requireEnabled({ page, context });
  const name = `Expiring integration ${crypto.randomUUID()}`;
  const { key, secret } = await createKey({ page, name, scopes: ["teams:read"] });
  expect(await request({ page, secret, path: "/credential" }).then((response) => response.status())).toBe(200);
  const expiredAt = Math.floor(Date.now() / 1_000) - 1;
  await queryLocalD1({ sql: `update api_key set expiresAt=${expiredAt} where id=${sqlStringLiteral(key.id)}` });
  expect(await request({ page, secret, path: "/credential" }).then((response) => response.status())).toBe(401);
  expect((await rawMcp({ page, secret, method: "tools/list" })).status()).toBe(401);
  await page.reload();
  await page.getByText(copy.activeListNote, { exact: true }).waitFor({ state: "visible", timeout });
  expect(await keyRow({ page, name }).count()).toBe(0);
  expect(await queryLocalD1({ sql: `select count(*) from api_key where id=${sqlStringLiteral(key.id)}` })).toBe("1");
}, journeyTimeout);

test.skipIf(expectedDeploymentDefault === undefined)("AK-F01 deployment default is inherited from deployment configuration", async () => {
  expect(["true", "false"]).toContain(expectedDeploymentDefault);
  const admin = await accountPage({ role: "admin", path: "/admin/config" });
  const region = featureRegion(admin);
  expect(await selectedOverride(region)).toBe("inherit");
  await region.getByText(switchCopy.deploymentSource, { exact: true }).waitFor({ state: "visible", timeout });
  const defaultValue = region.getByRole("row").filter({ has: admin.getByText(switchCopy.default, { exact: true }) });
  await defaultValue.getByText(expectedDeploymentDefault === "true" ? switchCopy.on : switchCopy.off, { exact: true }).waitFor({ state: "visible", timeout });
  const activation = region.getByRole("row").filter({ has: admin.getByText(DEFAULT_MESSAGES.Client.Admin.Config.activationState, { exact: true }) });
  await activation.getByText(expectedDeploymentDefault === "true" ? DEFAULT_MESSAGES.Client.Admin.Config.enabled : DEFAULT_MESSAGES.Client.Admin.Config.disabled, { exact: true }).waitFor({ state: "visible", timeout });
  await admin.goto(SETTINGS_API_MCP_PATH);
  await admin.getByRole("heading", { name: copy.title, exact: true }).waitFor({ state: "visible", timeout });
  if (expectedDeploymentDefault === "false") {
    await admin.getByText(copy.featureDisabled, { exact: true }).waitFor({ state: "visible", timeout });
    expect(await admin.getByRole("button", { name: copy.createButton, exact: true }).isDisabled()).toBe(true);
  } else {
    await expect.poll(() => admin.getByRole("button", { name: copy.createButton, exact: true }).isEnabled(), { timeout }).toBe(true);
    expect(await admin.getByText(copy.featureDisabled, { exact: true }).count()).toBe(0);
  }
}, journeyTimeout);

test("AK-F01 a disabled deployment keeps cookie metadata and revoke while rejecting both machine transports", async (context) => {
  const page = await accountPage();
  await page.getByRole("heading", { name: copy.title, exact: true }).waitFor({ state: "visible", timeout });
  if (!await page.getByText(copy.featureDisabled, { exact: true }).isVisible()) {
    expect(expectedDeploymentDefault).not.toBe("false");
    context.skip();
  }
  const userId = await currentFixtureUserId(page);
  const name = `Disabled existing integration ${crypto.randomUUID()}`;
  const secret = await seedExistingKey({ userId, name });
  await page.reload();
  await assertDisabledRecovery({ page, name, secret });
  const survivorName = `Disabled retained integration ${crypto.randomUUID()}`;
  const survivorSecret = await seedExistingKey({ userId, name: survivorName });
  const survivor = await readKey(survivorName);
  await revokeKey({ page, name });
  expect(await queryLocalD1({ sql: `select count(*) from api_key where userId=${sqlStringLiteral(userId)}` })).toBe("1");
  expect((await readKey(survivorName)).id).toBe(survivor.id);
  expect(await request({ page, secret, path: "/credential" }).then((response) => response.status())).toBe(401);
  expect((await rawMcp({ page, secret, method: "tools/list" })).status()).toBe(401);
  await assertDisabledRecovery({ page, name: survivorName, secret: survivorSecret });
  await revokeKey({ page, name: survivorName });
}, journeyTimeout);

// A renamed table faults the real server read; the opt-in requires the controller's isolated preview.
test.skipIf(process.env.API_KEY_D1_FAULT_ACCEPTANCE !== "1")("AK-U02 nonempty page read failure retains recovery through pending failure and pending success", async () => {
  await requireIsolatedFaultCandidate();
  const locale = "zh" satisfies Locale;
  const messages = await loadCatalog(locale);
  const local = messages.Client.Settings.ApiKeys;
  const errors = messages.Client.Errors;
  const page = await accountPage();
  const userId = await currentFixtureUserId(page);
  const name = `Read recovery ${crypto.randomUUID()}`;
  await seedExistingKey({ userId, name });
  const before = await readKey(name);
  await page.setViewportSize(narrowViewport);
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.goto(localizedPathname({ pathname: SETTINGS_API_MCP_PATH, locale }));
  await keyRow({ page, name }).waitFor({ state: "visible", timeout });
  expect(await queryLocalD1({ sql: `select count(*) from sqlite_master where type='table' and name=${sqlStringLiteral(readFailureTable)}` })).toBe("0");
  try {
    await queryLocalD1({ sql: `alter table api_key rename to ${readFailureTable}` });
    await page.reload();
    await page.getByText(errors.pageErrorTitle, { exact: true }).waitFor({ state: "visible", timeout });
    expect(await page.getByText(local.emptyTitle, { exact: true }).count()).toBe(0);
    expect(await page.getByRole("button", { name: local.createButton, exact: true }).count()).toBe(0);
    await retryHeldRead({ page, locale, name, result: "failure" });
    expect(await queryLocalD1({ sql: `select count(*) from ${readFailureTable} where id=${sqlStringLiteral(before.id)}` })).toBe("1");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  } finally {
    // Inspect schema even if the rename reply was lost, so a committed fixture change is restored.
    if (await queryLocalD1({ sql: `select count(*) from sqlite_master where type='table' and name=${sqlStringLiteral(readFailureTable)}` }) === "1") {
      await queryLocalD1({ sql: `alter table ${readFailureTable} rename to api_key` });
    }
    expect(await queryLocalD1({ sql: "select count(*) from sqlite_master where type='table' and name='api_key'" })).toBe("1");
    expect(await queryLocalD1({ sql: `select count(*) from sqlite_master where type='table' and name=${sqlStringLiteral(readFailureTable)}` })).toBe("0");
  }
  await retryHeldRead({ page, locale, name, result: "success" });
  expect(await readKey(name)).toEqual(before);
  await keyRow({ page, name }).getByText(formatApiKeyHint(before), { exact: true }).waitFor({ state: "visible", timeout });
  expect(await page.getByText(local.emptyTitle, { exact: true }).count()).toBe(0);
  expect(await page.getByText(errors.pageErrorTitle, { exact: true }).count()).toBe(0);
  await revokeKey({ page, name, locale });
}, journeyTimeout);

test.for(ENABLED_LOCALES)("narrow account and admin configuration paths stay usable in %s", { timeout: journeyTimeout }, async (locale, context) => {
  const page = await accountPage({ role: "admin" });
  await page.setViewportSize(narrowViewport);
  await page.goto(localizedPathname({ pathname: SETTINGS_API_MCP_PATH, locale }));
  const messages = await loadCatalog(locale);
  const localized = messages.Client.Settings.ApiKeys;
  await page.getByRole("heading", { name: localized.title, exact: true }).waitFor({ state: "visible", timeout });
  if (!await page.getByText(localized.featureDisabled, { exact: true }).isVisible()) {
    await requireEnabled({ page, context, locale });
    const name = `Localized integration ${locale} ${crypto.randomUUID()}`;
    const { secret } = await createKey({ page, name, scopes: ["teams:read"], locale });
    expect(await request({ page, secret, path: "/credential" }).then((response) => response.status())).toBe(200);
    await revokeKey({ page, name, locale });
  } else {
    expect(await page.getByRole("button", { name: localized.createButton, exact: true }).isDisabled()).toBe(true);
  }
  await page.goto(localizedPathname({ pathname: "/admin/config", locale }));
  const region = page.getByRole("region", { name: messages.Client.Admin.Config.switches.features.apiKeys.title, exact: true });
  await region.getByLabel(messages.Client.Admin.Config.switches.reason, { exact: true }).waitFor({ state: "visible", timeout });
  for (const choice of ["inherit", "on", "off"] as const) {
    await region.getByRole("radio", { name: messages.Client.Admin.Config.switches[choice], exact: true }).waitFor({ state: "visible", timeout });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto(localizedPathname({ pathname: "/admin/api-keys", locale }));
  const customer = messages.Client.Admin.CustomerApiKeys;
  await page.getByRole("heading", { name: customer.title, exact: true }).waitFor({ state: "visible", timeout });
  const queryField = page.getByLabel(customer.query, { exact: true });
  await fillField({ field: queryField, value: `Missing key ${crypto.randomUUID()}` });
  const filterSubmit = page.locator("form").filter({ has: queryField }).locator('button[type="submit"]');
  // Ant Design inserts whitespace between two-character Chinese button labels.
  await expect.poll(async () => (await filterSubmit.innerText()).replace(/\s+/gu, ""), { timeout }).toBe(customer.filter.replace(/\s+/gu, ""));
  await clickHydratedLocator(filterSubmit);
  await page.getByText(customer.filteredEmpty, { exact: true }).waitFor({ state: "visible", timeout });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("customer workbench paginates metadata, retains a failed revoke and exposes audit after deletion", async () => {
  const owner = await accountPage();
  const userId = await currentFixtureUserId(owner);
  const marker = `Customer key ${crypto.randomUUID()}`;
  const firstName = `${marker} A`;
  const secondName = `${marker} B`;
  const secret = await seedExistingKey({ userId, name: firstName });
  await seedExistingKey({ userId, name: secondName });
  const keys = [await readKey(firstName), await readKey(secondName)];
  // Fix ordering without relying on wall-clock seconds or a random identifier's collation.
  const now = Math.floor(Date.now() / 1_000);
  await queryLocalD1({ sql: `update api_key set createdAt=case when id=${sqlStringLiteral(keys[0].id)} then ${now} else ${now - 1} end where userId=${sqlStringLiteral(userId)}` });
  const path = `/admin/api-keys?userId=${encodeURIComponent(userId)}&query=${encodeURIComponent(marker)}&pageSize=1`;
  const admin = await accountPage({ role: "admin", path });
  const adminId = await currentFixtureUserId(admin);
  const local = DEFAULT_MESSAGES.Client.Admin.CustomerApiKeys;
  const translate = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.CustomerApiKeys" });
  const current = admin.getByRole("row").filter({ has: admin.getByRole("button", { name: keys[0].name, exact: true }) });
  await current.waitFor({ state: "visible", timeout });
  expect(await admin.getByRole("row").filter({ has: admin.getByRole("button", { name: keys[1].name, exact: true }) }).count()).toBe(0);
  await current.getByText(formatApiKeyHint(keys[0]), { exact: true }).waitFor({ state: "visible", timeout });
  expect(await current.getByRole("link").allTextContents()).toContain(fixtureEmails.get(owner));
  await current.getByText(local.account, { exact: true }).waitFor({ state: "visible", timeout });
  expect(await admin.locator("body").innerText().then((text) => text.includes(secret))).toBe(false);
  await captureSurface({ page: admin, surface: "admin-workbench", prepare: async () => current });
  await clickHydratedLocator(admin.getByTitle("2", { exact: true }));
  await admin.waitForURL((url) => url.searchParams.get("page") === "2", { timeout });
  await admin.getByRole("row").filter({ has: admin.getByRole("button", { name: keys[1].name, exact: true }) }).waitFor({ state: "visible", timeout });
  expect(await current.count()).toBe(0);
  await fillField({ field: admin.getByLabel(local.query, { exact: true }), value: firstName });
  await clickHydratedLocator(admin.getByRole("button", { name: local.filter, exact: true }));
  await admin.waitForURL((url) => url.searchParams.get("page") === "1" && url.searchParams.get("query") === firstName, { timeout });
  const row = admin.getByRole("row").filter({ has: admin.getByRole("button", { name: firstName, exact: true }) });
  await clickHydratedLocator(row.getByRole("button", { name: local.revoke, exact: true }));
  const confirmation = admin.getByRole("dialog", { name: local.revokeTitle, exact: true });
  await confirmation.getByText(translate("revokeDescription", { name: firstName }), { exact: true }).waitFor({ state: "visible", timeout });
  await clickHydratedLocator(confirmation.getByRole("button", { name: local.revoke, exact: true }));
  await expect.poll(() => confirmation.getByLabel(local.reason, { exact: true }).getAttribute("aria-invalid"), { timeout }).toBe("true");
  const reason = `Customer stopped integration ${crypto.randomUUID()}`;
  await fillField({ field: confirmation.getByLabel(local.reason, { exact: true }), value: reason });
  try {
    await queryLocalD1({ sql: `update user set role='user' where id=${sqlStringLiteral(adminId)}` });
    await clickHydratedLocator(confirmation.getByRole("button", { name: local.revoke, exact: true }));
    await confirmation.getByRole("status").waitFor({ state: "visible", timeout });
    expect(await confirmation.getByLabel(local.reason, { exact: true }).inputValue()).toBe(reason);
    expect((await readKey(firstName)).name).toBe(firstName);
  } finally {
    await queryLocalD1({ sql: `update user set role='admin' where id=${sqlStringLiteral(adminId)}` });
  }
  // The error callback can render before the action transition releases the form.
  await expect.poll(() => confirmation.getByLabel(local.reason, { exact: true }).isEnabled(), { timeout }).toBe(true);
  await clickHydratedLocator(confirmation.getByRole("button", { name: local.revoke, exact: true }));
  await confirmation.waitFor({ state: "hidden", timeout });
  await row.waitFor({ state: "detached", timeout });
  await admin.getByRole("status").getByText(local.revokedSuccess, { exact: true }).waitFor({ state: "visible", timeout });
  const key = await queryLocalD1({ sql: `select keyId from api_key_event where keyName=${sqlStringLiteral(firstName)} and event='revoked'` });
  expect(await queryLocalD1({ sql: `select count(*) from api_key where id=${sqlStringLiteral(key)}` })).toBe("0");
  expect(await queryLocalD1({ sql: `select actorKind || '|' || actorId || '|' || reason from api_key_event where keyId=${sqlStringLiteral(key)} and event='revoked'` })).toBe(`admin|${adminId}|${reason}`);
  await clickHydratedLocator(admin.getByRole("tab", { name: local.history, exact: true }));
  const history = admin.getByRole("row").filter({ has: admin.getByRole("button", { name: firstName, exact: true }) });
  await history.waitFor({ state: "visible", timeout });
  expect(await history.getByRole("button", { name: local.revoke, exact: true }).isDisabled()).toBe(true);
  await clickHydratedLocator(history.getByRole("button", { name: firstName, exact: true }));
  const detail = admin.getByRole("dialog", { name: local.auditTitle, exact: true });
  await detail.getByText(reason, { exact: true }).waitFor({ state: "visible", timeout });
  await detail.getByText(firstName, { exact: true }).waitFor({ state: "visible", timeout });
  await admin.setViewportSize(narrowViewport);
  await expect.poll(() => admin.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), { timeout }).toBe(true);
  expect(await detail.innerText().then((text) => text.includes(secret))).toBe(false);
  await captureSurface({ page: admin, surface: "admin-history-drawer", prepare: async () => {
    await detail.getByText(reason, { exact: true }).waitFor({ state: "visible", timeout });
    return detail;
  } });
}, journeyTimeout);

// This changes shared admission. The controller opts in for this file's isolated validation window.
test.skipIf(process.env.API_KEY_GLOBAL_ACCEPTANCE !== "1")("API Key switch rejects stale editors and stale grants, preserves history and resumes live keys", async () => {
  const admin = await accountPage({ role: "admin", path: "/admin/config" });
  const original = await selectedOverride(featureRegion(admin));
  const run = crypto.randomUUID();
  const offReason = `Pause API Keys ${run}`;
  const staleReason = `Reject stale API Key editor ${run}`;
  const failures: Error[] = [];
  let phase = "enable runtime override";
  try {
    await saveOverride({ page: admin, choice: "on", reason: `Enable API Key acceptance ${run}` });
    const stale = await admin.context().newPage();
    await stale.goto("/admin/config");
    await featureRegion(stale).getByLabel(switchCopy.reason, { exact: true }).waitFor({ state: "visible", timeout });
    phase = "create exact customer keys";
    const user = await accountPage();
    const name = `Paused live integration ${run}`;
    const { secret } = await createKey({ page: user, name, scopes: ["teams:read"] });
    const revokedName = `Revoked while paused ${run}`;
    const { secret: revokedSecret, key: revoked } = await createKey({ page: user, name: revokedName, scopes: ["teams:read"] });
    const expiredName = `Expired while paused ${run}`;
    const { secret: expiredSecret, key: expired } = await createKey({ page: user, name: expiredName, scopes: ["teams:read"] });
    const editorPage = await user.context().newPage();
    await editorPage.goto(SETTINGS_API_MCP_PATH);
    await clickHydratedLocator(keyRow({ page: editorPage, name }).getByRole("button", { name: copy.editScopes, exact: true }));
    const editor = editorPage.getByRole("dialog", { name: copy.editScopesDialogTitle, exact: true });
    await setGrant({ dialog: editor, scope: "teams:write", checked: true });
    const refusedName = `Refused while paused ${run}`;
    await openDraft({ page: user, name: refusedName });
    const draft = user.getByRole("dialog", { name: copy.createDialogTitle, exact: true });
    await setGrant({ dialog: draft, scope: "teams:read", checked: true });

    phase = "disable and refuse stale grants";
    const beforeRevision = await queryLocalD1({ sql: "select revision from feature_override where key='apiKeys'" });
    await chooseOverride({ page: admin, choice: "off", reason: " " });
    await clickHydratedLocator(featureRegion(admin).getByRole("button", { name: switchCopy.save, exact: true }));
    await expect.poll(() => featureRegion(admin).getByLabel(switchCopy.reason, { exact: true }).getAttribute("aria-invalid"), { timeout }).toBe("true");
    expect(await queryLocalD1({ sql: "select revision from feature_override where key='apiKeys'" })).toBe(beforeRevision);
    await saveOverride({ page: admin, choice: "off", reason: offReason });
    await admin.getByRole("table", { name: switchCopy.historyTitle, exact: true }).getByText(offReason, { exact: true }).waitFor({ state: "visible", timeout });
    await clickHydratedLocator(editor.getByRole("button", { name: copy.saveScopes, exact: true }));
    await editor.getByRole("alert").getByText(copy.errorFeatureDisabled, { exact: true }).waitFor({ state: "visible", timeout });
    expect((await readKey(name)).scopes).toEqual(["teams:read"]);
    await clickHydratedLocator(draft.getByRole("button", { name: copy.createButton, exact: true }));
    await draft.getByRole("alert").getByText(copy.errorFeatureDisabled, { exact: true }).waitFor({ state: "visible", timeout });
    expect(await draft.getByLabel(copy.nameLabel, { exact: true }).inputValue()).toBe(refusedName);
    expect(await queryLocalD1({ sql: `select count(*) from api_key where name=${sqlStringLiteral(refusedName)}` })).toBe("0");
    phase = "read paused key metadata and revoke";
    await user.reload();
    await assertDisabledRecovery({ page: user, name, secret });
    await revokeKey({ page: user, name: revokedName });
    await queryLocalD1({ sql: `update api_key set expiresAt=${Math.floor(Date.now() / 1_000) - 1} where id=${sqlStringLiteral(expired.id)}` });
    await user.reload();
    await keyRow({ page: user, name }).waitFor({ state: "visible", timeout });
    expect(await keyRow({ page: user, name: revokedName }).count()).toBe(0);
    expect(await keyRow({ page: user, name: expiredName }).count()).toBe(0);

    phase = "refuse stale feature editor";
    await chooseOverride({ page: stale, choice: "inherit", reason: staleReason });
    await clickHydratedLocator(featureRegion(stale).getByRole("button", { name: switchCopy.save, exact: true }));
    await featureRegion(stale).getByRole("status").getByText(switchCopy.conflict, { exact: true }).waitFor({ state: "visible", timeout });
    expect(await featureRegion(stale).getByLabel(switchCopy.reason, { exact: true }).inputValue()).toBe(staleReason);
    expect(await queryLocalD1({ sql: `select count(*) from feature_override_change where reason=${sqlStringLiteral(staleReason)}` })).toBe("0");
    phase = "resume original live credentials";
    await saveOverride({ page: admin, choice: "on", reason: `Resume API Keys ${run}` });
    expect(await request({ page: user, secret, path: "/credential" }).then((response) => response.status())).toBe(200);
    expect((await rawMcp({ page: user, secret, method: "tools/list" })).status()).toBe(200);
    for (const stoppedSecret of [revokedSecret, expiredSecret]) {
      expect(await request({ page: user, secret: stoppedSecret, path: "/credential" }).then((response) => response.status())).toBe(401);
      expect((await rawMcp({ page: user, secret: stoppedSecret, method: "tools/list" })).status()).toBe(401);
    }
    expect(await queryLocalD1({ sql: `select count(*) from api_key where id=${sqlStringLiteral(revoked.id)}` })).toBe("0");
    expect(await queryLocalD1({ sql: `select count(*) from api_key where id=${sqlStringLiteral(expired.id)}` })).toBe("1");
    phase = "revoke original key and return to inherit";
    await user.reload();
    await revokeKey({ page: user, name });
    await saveOverride({ page: admin, choice: "inherit", reason: `Inherit API Key deployment ${run}` });
    await featureRegion(admin).getByText(switchCopy.deploymentSource, { exact: true }).waitFor({ state: "visible", timeout });
    expect(await queryLocalD1({ sql: `select count(*) from feature_override_change where reason=${sqlStringLiteral(offReason)}` })).toBe("1");
  } catch (error) {
    failures.push(apiKeyJourneyFailure({ phase, error }));
  } finally {
    try {
      await admin.goto("/admin/config");
      await saveOverride({ page: admin, choice: original, reason: `Restore API Key override ${run}` });
    } catch (error) {
      failures.push(apiKeyJourneyFailure({ phase: "restore original runtime override", error }));
    }
  }
  if (failures.length > 0) {
    throw new AggregateError(failures, "API Key feature switch or original override cleanup failed");
  }
}, scaleE2ETimeout(180_000));

function apiKeyJourneyFailure({ phase, error }: { phase: string; error: unknown }): Error {
  let detail = error instanceof Error ? error.stack ?? error.message : String(error);
  for (const prefix of API_KEY_PREFIXES) {
    detail = detail.replace(new RegExp(`${escapeRegExp(prefix)}[A-Za-z0-9]+`, "gu"), "[redacted API key]");
  }
  // Keep the original diagnostic text, without attaching an error object that may retain a secret.
  return new Error(`${phase}: ${detail}`);
}

async function requireIsolatedFaultCandidate() {
  const requested = process.env.API_KEY_ISOLATED_CANDIDATE_DIR;
  if (!requested || process.env.API_KEY_GLOBAL_ACCEPTANCE !== "1") {
    throw new Error("D1 UI faults require explicit isolated candidate and global acceptance opt-ins.");
  }
  const [candidate, cwd, temporaryRoot] = await Promise.all([realpath(requested), realpath(process.cwd()), realpath("/tmp")]);
  const hostname = new URL(baseURL).hostname;
  if (candidate !== cwd || !candidate.startsWith(`${temporaryRoot}/`) || !["127.0.0.1", "localhost", "[::1]"].includes(hostname)) {
    throw new Error("D1 UI faults require a candidate under /tmp and its loopback preview.");
  }
}

async function retryHeldRead({ page, locale, name, result }: { page: Page; locale: Locale; name: string; result: "success" | "failure" }) {
  const messages = await loadCatalog(locale);
  const errors = messages.Client.Errors;
  const local = messages.Client.Settings.ApiKeys;
  const pathname = new URL(page.url()).pathname;
  let intercepted = false;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  // Only pace the page read. The server still produces the real success or D1 error result.
  await page.route("**/*", async (route) => {
    const outgoing = route.request();
    if (!intercepted && outgoing.method() === "GET" && new URL(outgoing.url()).pathname === pathname && outgoing.headers().rsc === "1") {
      intercepted = true;
      await gate;
    }
    await route.continue();
  });
  try {
    const retry = page.getByRole("button", { name: errors.retry, exact: true });
    await retry.waitFor({ state: "visible", timeout });
    await clickHydratedLocator(retry);
    await expect.poll(() => intercepted, { timeout }).toBe(true);
    const pending = page.getByRole("button", { name: errors.retrying, exact: true });
    await pending.waitFor({ state: "visible", timeout });
    expect(await pending.isDisabled()).toBe(true);
    expect(await page.getByText(local.emptyTitle, { exact: true }).count()).toBe(0);
    release();
    if (result === "success") {
      await keyRow({ page, name }).waitFor({ state: "visible", timeout });
    } else {
      await retry.waitFor({ state: "visible", timeout });
      await expect.poll(() => retry.isEnabled(), { timeout }).toBe(true);
      await page.getByText(errors.pageErrorTitle, { exact: true }).waitFor({ state: "visible", timeout });
      expect(await page.getByText(local.emptyTitle, { exact: true }).count()).toBe(0);
    }
  } finally {
    release();
    await finishOwnedKeyRoutes(page);
  }
}

async function accountPage({ role = "user", path = SETTINGS_API_MCP_PATH }: { role?: "admin" | "user"; path?: string } = {}) {
  const email = `api-key-${crypto.randomUUID()}@example.com`;
  await createVerifiedUserInLocalD1({ email, role, idPrefix: "usr_apikey_e2e" });
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD, redirectPath: path, expectedPathname: new URL(path, baseURL).pathname });
  const page = await pageFromSignedInFrame(path);
  fixtureEmails.set(page, email);
  return page;
}

async function pageFromSignedInFrame(path: string): Promise<Page> {
  const context = await browser.newContext({ baseURL });
  contexts.push(context);
  // Shared auth helpers own sign-in; copy only the session and its client hint into the native Page.
  for (const name of [SESSION_COOKIE_NAME, AUTH_SESSION_PRESENT_COOKIE_NAME]) {
    const value = await getAppCookie(name);
    if (value) {
      await context.addCookies([{ name, value, url: baseURL }]);
    }
  }
  const page = await context.newPage();
  page.setDefaultTimeout(timeout);
  page.setDefaultNavigationTimeout(timeout);
  await page.goto(path);
  return page;
}

async function requireEnabled({ page, context, locale = DEFAULT_LOCALE }: { page: Page; context: TestContext; locale?: Locale }) {
  const local = (await loadCatalog(locale)).Client.Settings.ApiKeys;
  await page.getByRole("heading", { name: local.title, exact: true }).waitFor({ state: "visible", timeout });
  if (await page.getByText(local.featureDisabled, { exact: true }).isVisible()) {
    context.skip();
  }
  await expect.poll(() => page.getByRole("button", { name: local.createButton, exact: true }).isEnabled(), { timeout }).toBe(true);
}

function keyRow({ page, name }: { page: Page; name: string }) {
  return page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
}

async function openDraftFields({ page, name, locale = DEFAULT_LOCALE }: { page: Page; name: string; locale?: Locale }) {
  const local = (await loadCatalog(locale)).Client.Settings.ApiKeys;
  await clickHydratedLocator(page.getByRole("button", { name: local.createButton, exact: true }));
  const draft = page.getByRole("dialog", { name: local.createDialogTitle, exact: true });
  await fillField({ field: draft.getByLabel(local.nameLabel, { exact: true }), value: name });
}

// Observe opening only; stop before any credential mutation or secret delivery.
async function openDraft({ page, name, locale = DEFAULT_LOCALE }: { page: Page; name: string; locale?: Locale }) {
  const local = (await loadCatalog(locale)).Client.Settings.ApiKeys;
  const events: (DraftPageDiagnosticEvent & { atMs: number })[] = [];
  const pending = new Map<string, number>();
  const observedRequests = new WeakSet<Request>();
  function record(event: DraftPageDiagnosticEvent) {
    if (events.length === draftDiagnosticLimit) {
      events.shift();
    }
    events.push({ atMs: Date.now(), ...event });
  }
  function requestStarted(request: Request) {
    const category = request.resourceType();
    observedRequests.add(request);
    pending.set(category, (pending.get(category) ?? 0) + 1);
    record({ event: "request", category, method: request.method() });
  }
  function requestFinished(request: Request) {
    const category = request.resourceType();
    if (observedRequests.delete(request)) {
      pending.set(category, (pending.get(category) ?? 0) - 1);
    }
    record({ event: request.failure() ? "requestfailed" : "requestfinished", category });
  }
  function pageError(error: Error) {
    record({ event: "pageerror", name: error.name });
  }
  function consoleError(message: ConsoleMessage) {
    if (message.type() === "error") {
      record({ event: "console.error" });
    }
  }
  function navigated(frame: Frame) {
    if (frame === page.mainFrame()) {
      const url = new URL(frame.url());
      record({ event: "navigation", origin: url.origin, pathname: url.pathname.slice(0, draftDiagnosticTextLimit) });
    }
  }
  page.on("request", requestStarted);
  page.on("requestfinished", requestFinished);
  page.on("requestfailed", requestFinished);
  page.on("pageerror", pageError);
  page.on("console", consoleError);
  page.on("framenavigated", navigated);
  const trace = await page.evaluateHandle(({ triggerLabel, title, nameLabel, limit }) => {
    interface DraftDomDiagnosticEvent {
      event: Event["type"];
      state: ReturnType<typeof sample>;
      trusted?: Event["isTrusted"];
      defaultPrevented?: Event["defaultPrevented"];
      targetTag?: Element["tagName"];
      targetRole?: ReturnType<Element["getAttribute"]>;
      attribute?: MutationRecord["attributeName"];
    }
    const events: (DraftDomDiagnosticEvent & { atMs: number })[] = [];
    const abort = new AbortController();
    const originalTrigger = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.trim() === triggerLabel);
    function sample() {
      const trigger = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.trim() === triggerLabel);
      const propsKey = trigger && Object.keys(trigger).find((key) => key.startsWith("__reactProps$"));
      const props = trigger && propsKey ? (trigger as unknown as Record<string, { onClick?: unknown }>)[propsKey] : undefined;
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
      return {
        originalTriggerConnected: Boolean(originalTrigger?.isConnected),
        trigger: trigger ? { connected: trigger.isConnected, disabled: trigger.disabled, type: trigger.type, expanded: trigger.getAttribute("aria-expanded"), controls: trigger.getAttribute("aria-controls"), reactProps: Boolean(propsKey), clickHandler: typeof props?.onClick === "function" } : null,
        activeElement: { tag: document.activeElement?.tagName, role: document.activeElement?.getAttribute("role") },
        bodyRoles: Array.from(document.body.querySelectorAll("[role]")).slice(0, limit).map((element) => ({ tag: element.tagName, role: element.getAttribute("role"), visible: element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) })),
        dialogCount: dialogs.length,
        dialogs: dialogs.slice(0, limit).map((dialog) => {
          const style = getComputedStyle(dialog);
          const labelledBy = (dialog.getAttribute("aria-labelledby") ?? "").split(/\s+/);
          const labels = Array.from(dialog.querySelectorAll("label")).filter((label) => label.textContent?.trim() === nameLabel);
          return {
            role: dialog.getAttribute("role"), labelledBy,
            expectedTitle: labelledBy.some((id) => document.getElementById(id)?.textContent?.trim() === title),
            ariaLabelMatchesTitle: dialog.getAttribute("aria-label") === title,
            visible: dialog.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
            display: style.display, visibility: style.visibility, opacity: style.opacity,
            hidden: dialog.hidden, ariaHidden: dialog.getAttribute("aria-hidden"),
            inputCount: dialog.querySelectorAll("input").length,
            nameLabels: labels.slice(0, limit).map((label) => ({ associated: Boolean(label.control), insideDialog: Boolean(label.control && dialog.contains(label.control)), controlVisible: label.control?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) })),
          };
        }),
      };
    }
    function record(event: DraftDomDiagnosticEvent) {
      if (events.length === limit) {
        events.shift();
      }
      events.push({ atMs: Math.round(performance.now()), ...event });
    }
    const before = sample();
    for (const type of ["pointerdown", "pointerup", "click"]) {
      document.addEventListener(type, (event) => {
        const target = event.target instanceof Element ? event.target : null;
        queueMicrotask(() => record({ event: type, trusted: event.isTrusted, defaultPrevented: event.defaultPrevented, targetTag: target?.tagName, targetRole: target?.getAttribute("role"), state: sample() }));
      }, { capture: true, signal: abort.signal });
    }
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.target instanceof Element && mutation.target.getAttribute("aria-haspopup") === "dialog") {
          record({ event: "trigger-attribute", attribute: mutation.attributeName, state: sample() });
        }
      }
    });
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["aria-expanded", "aria-controls", "data-popup-open"] });
    return {
      read: () => ({ before, events, after: sample() }),
      stop: () => {
        abort.abort();
        observer.disconnect();
      },
    };
  }, { triggerLabel: local.createButton, title: local.createDialogTitle, nameLabel: local.nameLabel, limit: draftDiagnosticLimit }).catch(() => undefined);
  try {
    await openDraftFields({ page, name, locale });
  } catch (error) {
    try {
      const url = new URL(page.url());
      const dom = await trace?.evaluate((capture) => capture.read()).catch(() => undefined);
      console.info("[API key draft opening diagnostics]", JSON.stringify({
        origin: url.origin, pathname: url.pathname.slice(0, draftDiagnosticTextLimit), captureStartedAfterPageLoad: true,
        events, observedPendingByCategory: Object.fromEntries(pending),
        dom: dom ?? "unavailable",
      }));
    } catch {
      console.info("[API key draft opening diagnostics] unavailable");
    }
    throw error;
  } finally {
    page.off("request", requestStarted);
    page.off("requestfinished", requestFinished);
    page.off("requestfailed", requestFinished);
    page.off("pageerror", pageError);
    page.off("console", consoleError);
    page.off("framenavigated", navigated);
    // Diagnostic cleanup cannot replace the original operation's failure.
    await trace?.evaluate((capture) => capture.stop()).catch(() => {});
    await trace?.dispose().catch(() => {});
  }
}

async function createKey({ page, name, scopes, locale = DEFAULT_LOCALE }: { page: Page; name: string; scopes: ApiScope[]; locale?: Locale }) {
  await openDraft({ page, name, locale });
  const local = (await loadCatalog(locale)).Client.Settings.ApiKeys;
  const draft = page.getByRole("dialog", { name: local.createDialogTitle, exact: true });
  for (const scope of scopes) {
    await setGrant({ dialog: draft, scope, checked: true, locale });
  }
  return submitDraft({ page, name, locale });
}

async function submitDraft({ page, name, locale = DEFAULT_LOCALE }: { page: Page; name: string; locale?: Locale }) {
  const local = (await loadCatalog(locale)).Client.Settings.ApiKeys;
  await clickHydratedLocator(page.getByRole("dialog", { name: local.createDialogTitle, exact: true }).getByRole("button", { name: local.createButton, exact: true }));
  const delivery = page.getByRole("dialog", { name: local.secretTitle, exact: true });
  await waitForOwnedKeyRoute({ page, waiting: delivery.waitFor({ state: "visible", timeout }) });
  const secret = (await delivery.locator("code").allTextContents()).map((value) => value.trim()).find(looksLikeApiKey);
  if (!secret) {
    throw new Error("Expected the one-time API Key secret display.");
  }
  expect(await page.evaluate((value) => [...Object.values(localStorage), ...Object.values(sessionStorage)].some((entry) => entry.includes(value)), secret)).toBe(false);
  expect(page.url().includes(secret)).toBe(false);
  await clickHydratedLocator(delivery.getByRole("button", { name: local.secretDone, exact: true }));
  await delivery.waitFor({ state: "hidden", timeout });
  await keyRow({ page, name }).waitFor({ state: "visible", timeout });
  await page.reload();
  await keyRow({ page, name }).waitFor({ state: "visible", timeout });
  expect(await page.locator("code").allTextContents().then((entries) => entries.some((entry) => entry.includes(secret)))).toBe(false);
  return { key: await readKey(name), secret };
}

async function grantName({ scope, locale = DEFAULT_LOCALE }: { scope: ApiScope; locale?: Locale }) {
  const translate = await getTranslator({ locale, namespace: "Client.Settings.ApiKeys" });
  const resources: Record<string, string> = (await loadCatalog(locale)).Client.ApiScopeSummary.resources;
  const resource = apiScopeResource(scope);
  return translate(apiScopeAction(scope) === "read" ? "readResource" : "writeResource", { resource: resources[resource] ?? resource });
}

async function setGrant({ dialog, scope, checked, locale = DEFAULT_LOCALE }: { dialog: Locator; scope: ApiScope; checked: boolean; locale?: Locale }) {
  const checkbox = dialog.getByRole("checkbox", { name: await grantName({ scope, locale }), exact: true });
  await checkbox.waitFor({ state: "visible", timeout });
  if (await checkbox.isChecked() !== checked) {
    await clickHydratedLocator(checkbox);
  }
  await expect.poll(() => checkbox.isChecked(), { timeout }).toBe(checked);
}

async function revokeKey({ page, name, locale = DEFAULT_LOCALE }: { page: Page; name: string; locale?: Locale }) {
  const local = (await loadCatalog(locale)).Client.Settings.ApiKeys;
  const translate = await getTranslator({ locale, namespace: "Client.Settings.ApiKeys" });
  const row = keyRow({ page, name });
  await clickHydratedLocator(row.getByRole("button", { name: local.revoke, exact: true }));
  const confirmation = page.getByRole("dialog", { name: local.revokeConfirmTitle, exact: true });
  await confirmation.getByText(translate("revokeNamedDescription", { name }), { exact: true }).waitFor({ state: "visible", timeout });
  await clickHydratedLocator(confirmation.getByRole("button", { name: local.revoke, exact: true }));
  await confirmation.waitFor({ state: "hidden", timeout });
  await row.waitFor({ state: "detached", timeout });
}

function request({ page, secret, path }: { page: Page; secret: string; path: string }) {
  return page.request.get(`${API_V1_BASE_PATH}${path}`, { headers: { authorization: `Bearer ${secret}` } });
}

function rawMcp({ page, secret, method, params = {} }: McpRequest) {
  return page.request.post(MCP_PATH, {
    headers: { authorization: `Bearer ${secret}`, accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: crypto.randomUUID(), method, params },
  });
}

async function mcp(input: McpRequest): Promise<McpResponse> {
  const response = await rawMcp(input);
  expect(response.status()).toBe(200);
  const payload = await response.text();
  const data = payload.split("\n").find((line) => line.startsWith("data: "));
  const parsed = JSON.parse(data ? data.slice(6) : payload) as McpResponse;
  expect(parsed.error).toBeUndefined();
  return parsed;
}

async function readKey(name: string): Promise<FixtureKey> {
  const value = await queryLocalD1({ sql: `select json_object('id',id,'name',name,'userId',userId,'teamId',teamId,'keyPrefix',keyPrefix,'last4',last4,'scopes',json(scopes),'expiresAt',expiresAt) from api_key where name=${sqlStringLiteral(name)}` });
  if (!value) {
    throw new Error("Expected the test-owned API Key row.");
  }
  return JSON.parse(value) as FixtureKey;
}

async function seedExistingKey({ userId, name }: { userId: string; name: string }) {
  const generated = await generateApiKey();
  const now = Math.floor(Date.now() / 1_000);
  await queryLocalD1({ sql: `insert into api_key (id,createdAt,updatedAt,updateCounter,userId,teamId,name,keyHash,keyPrefix,last4,scopes,expiresAt,revokedAt,lastUsedAt) values (${sqlStringLiteral(`akey_${crypto.randomUUID()}`)},${now},${now},0,${sqlStringLiteral(userId)},null,${sqlStringLiteral(name)},${sqlStringLiteral(generated.hash)},${sqlStringLiteral(generated.prefix)},${sqlStringLiteral(generated.last4)},'["teams:read"]',null,null,null)` });
  return generated.secret;
}

async function currentFixtureUserId(page: Page) {
  const email = fixtureEmails.get(page);
  if (!email) {
    throw new Error("Expected the authenticated test-owned account.");
  }
  return queryLocalD1({ sql: `select id from user where email=${sqlStringLiteral(email)}` });
}

async function assertDisabledRecovery({ page, name, secret }: { page: Page; name: string; secret: string }) {
  await page.getByText(copy.featureDisabled, { exact: true }).waitFor({ state: "visible", timeout });
  expect(await page.getByRole("button", { name: copy.createButton, exact: true }).isDisabled()).toBe(true);
  const row = keyRow({ page, name });
  await row.waitFor({ state: "visible", timeout });
  expect(await row.getByRole("button", { name: copy.editScopes, exact: true }).isDisabled()).toBe(true);
  expect(await row.getByRole("button", { name: copy.revoke, exact: true }).isEnabled()).toBe(true);
  expect(await request({ page, secret, path: "/credential" }).then((response) => response.status())).toBe(401);
  expect((await rawMcp({ page, secret, method: "tools/list" })).status()).toBe(401);
}

function featureRegion(page: Page) {
  return page.getByRole("region", { name: switchCopy.features.apiKeys.title, exact: true });
}

async function selectedOverride(region: Locator): Promise<OverrideChoice> {
  await region.waitFor({ state: "visible", timeout });
  for (const choice of ["inherit", "on", "off"] as const) {
    if (await region.getByRole("radio", { name: switchCopy[choice], exact: true }).isChecked()) {
      return choice;
    }
  }
  throw new Error("Expected the API Key switch's persisted selection.");
}

async function chooseOverride({ page, choice, reason }: { page: Page; choice: OverrideChoice; reason: string }) {
  const region = featureRegion(page);
  const radio = region.getByRole("radio", { name: switchCopy[choice], exact: true });
  await radio.waitFor({ state: "visible", timeout });
  if (!await radio.isChecked()) {
    await clickHydratedLocator(radio);
  }
  await fillField({ field: region.getByLabel(switchCopy.reason, { exact: true }), value: reason });
}

async function saveOverride(input: { page: Page; choice: OverrideChoice; reason: string }) {
  await chooseOverride(input);
  const region = featureRegion(input.page);
  await clickHydratedLocator(region.getByRole("button", { name: switchCopy.save, exact: true }));
  await expect.poll(() => region.getByLabel(switchCopy.reason, { exact: true }).inputValue(), { timeout }).toBe("");
  await expect.poll(() => region.getByRole("button", { name: switchCopy.save, exact: true }).isEnabled(), { timeout }).toBe(true);
}

async function fillField({ field, value }: { field: Locator; value: string }) {
  await clickHydratedLocator(field);
  await field.fill(value);
  await expect.poll(() => field.inputValue(), { timeout }).toBe(value);
}

async function captureSurface({ page, surface, prepare }: {
  page: Page;
  surface: "resource-draft" | "account-ledger" | "team-ledger" | "admin-workbench" | "admin-history-drawer";
  prepare: () => Promise<Locator>;
}) {
  const originalViewport = page.viewportSize();
  const originalTheme = await page.evaluate(() => localStorage.getItem("theme"));
  let lightBackground: string | undefined;
  try {
    // Reuse the stored-theme/reload path from admin-config-theme; prepare only reads or opens a draft.
    for (const theme of ["light", "dark"] as const) {
      await page.evaluate((value) => localStorage.setItem("theme", value), theme);
      await page.reload();
      await expect.poll(() => page.locator("html").evaluate((element, value) => element.classList.contains(value), theme), { timeout }).toBe(true);
      const target = await prepare();
      await target.waitFor({ state: "visible", timeout });
      await expect.poll(() => target.evaluate((element) => Object.keys(element).some((key) => key.startsWith("__reactProps$"))), { timeout }).toBe(true);
      if (surface === "admin-workbench" || surface === "admin-history-drawer") {
        const themed = surface === "admin-workbench" ? page.locator(".ant-table").first() : page.locator(".ant-drawer-content");
        if (theme === "light") {
          lightBackground = await themed.evaluate((element) => getComputedStyle(element).backgroundColor);
        } else {
          await expect.poll(() => themed.evaluate((element) => getComputedStyle(element).backgroundColor), { timeout }).not.toBe(lightBackground);
        }
      }
      for (const [size, viewport] of Object.entries(captureViewports)) {
        await page.setViewportSize(viewport);
        await target.waitFor({ state: "visible", timeout });
        await page.evaluate(async () => { await document.fonts.ready; });
        await target.scrollIntoViewIfNeeded();
        // This guard stays next to the only screenshot call, including future capture sites.
        expect(await page.getByRole("dialog", { name: copy.secretTitle, exact: true }).count()).toBe(0);
        expect(await page.getByRole("button", { name: copy.secretDone, exact: true }).count()).toBe(0);
        await page.screenshot({ path: `${screenshotDirectory}/${surface}-${size}-${theme}.png`, animations: "disabled", caret: "hide" });
      }
    }
  } finally {
    if (originalViewport) {
      await page.setViewportSize(originalViewport);
    }
    await page.evaluate((value) => {
      if (value === null) {
        localStorage.removeItem("theme");
      } else {
        localStorage.setItem("theme", value);
      }
    }, originalTheme);
    await page.reload();
    await prepare();
  }
}

type OverrideChoice = "inherit" | "on" | "off";
interface DraftPageDiagnosticEvent {
  event: "request" | "requestfinished" | "requestfailed" | "pageerror" | "console.error" | "navigation";
  category?: ReturnType<Request["resourceType"]>;
  method?: ReturnType<Request["method"]>;
  name?: Error["name"];
  origin?: URL["origin"];
  pathname?: URL["pathname"];
}
interface FixtureKey {
  id: string;
  name: string;
  userId: string;
  teamId: string | null;
  keyPrefix: string;
  last4: string;
  scopes: ApiScope[];
  expiresAt: number | null;
}
interface McpRequest {
  page: Page;
  secret: string;
  method: string;
  params?: Record<string, unknown>;
}
interface McpResponse {
  error?: { code: number; message: string };
  result?: { tools?: { name: string }[]; content?: { type: string; text: string }[]; isError?: boolean };
}

interface BrowserRpcSchema {
  safeParse(value: unknown): { success: boolean; data?: unknown };
}

interface BrowserRpcOperation {
  route: { operationId?: string };
  inputSchema?: BrowserRpcSchema;
  outputSchema?: Schema<unknown, unknown>;
}

function browserRpcUrl({ page, operation }: { page: Page; operation: BrowserRpcOperation }): string {
  const operationId = operation.route.operationId;
  if (!operationId) {
    throw new Error("Expected the browser RPC operation identity.");
  }
  return new URL(`${BROWSER_RPC_BASE_PATH}/${operationId}`, page.url()).href;
}

function isBrowserRpcRequest({ request, page, url }: { request: Request; page: Page; url: string }): boolean {
  return request.method() === "POST" && request.url() === url && request.resourceType() === "fetch"
    && request.frame() === page.mainFrame();
}

function parseBrowserRpcInput({ operation, body, label }: { operation: BrowserRpcOperation; body: unknown; label: string }): unknown {
  if (!operation.inputSchema) {
    throw new Error(`${label}: native input schema is missing.`);
  }
  let decoded: unknown;
  try {
    decoded = rpcCodec.deserialize(body);
  } catch (error) {
    throw new Error(`${label}: native RPC input could not be decoded.`, { cause: error });
  }
  const parsed = operation.inputSchema.safeParse(decoded);
  if (!parsed.success) {
    throw new Error(`${label}: native RPC input did not match its contract.`);
  }
  return parsed.data;
}

async function readBrowserRpcSuccess({ response, operation, label }: { response: APIResponse; operation: BrowserRpcOperation; label: string }): Promise<unknown> {
  if (response.status() !== 200) {
    throw new Error(`${label}: expected a successful native RPC response, received ${response.status()}.`);
  }
  if (response.headers()["content-type"]?.split(";", 1)[0] !== "application/json") {
    throw new Error(`${label}: expected an application/json native RPC response.`);
  }
  let wire: unknown;
  try {
    wire = await response.json();
  } catch (error) {
    throw new Error(`${label}: native RPC response was not valid JSON.`, { cause: error });
  }
  let value: unknown;
  try {
    value = rpcCodec.deserialize(wire);
  } catch (error) {
    throw new Error(`${label}: native RPC response could not be decoded.`, { cause: error });
  }
  if (operation.outputSchema) {
    const parsed = await operation.outputSchema["~standard"].validate(value);
    if (parsed.issues) {
      throw new Error(`${label}: native RPC output did not match its contract.`);
    }
    return parsed.value;
  }
  return value;
}

function createApiKeyInput(value: unknown): { name: string; scopes: string[]; teamId?: string | null; expiresInDays?: number } {
  if (typeof value !== "object" || value === null || !("body" in value)) {
    throw new Error("Expected the native public API Key input wrapper.");
  }
  return createApiKeySchema.parse(value.body);
}

function assertCreatedApiKeyReceipt({ value, name, scope }: { value: unknown; name: string; scope: string }): string {
  if (typeof value !== "object" || value === null || !("key" in value) || !("secret" in value)) {
    throw new Error("Expected the native API Key creation receipt.");
  }
  if (typeof value.secret !== "string" || !looksLikeApiKey(value.secret)) {
    throw new Error("Native API Key creation receipt did not contain the one-time secret.");
  }
  if (typeof value.key !== "object" || value.key === null) {
    throw new Error("Native API Key creation receipt did not contain key metadata.");
  }
  const key = value.key;
  if (!("id" in key) || typeof key.id !== "string" || key.id.length === 0 || !("name" in key) || key.name !== name
    || !("scopes" in key) || !Array.isArray(key.scopes) || key.scopes.length !== 1 || key.scopes[0] !== scope) {
    throw new Error("Native API Key creation receipt did not preserve the submitted identity and scope.");
  }
  return key.id;
}

function assertPublicApiKeysReceipt({ value, name }: { value: unknown; name: string }): void {
  if (typeof value !== "object" || value === null || !("apiKeys" in value) || !Array.isArray(value.apiKeys)
    || !("featureState" in value) || !["enabled", "disabled", "unavailable"].includes(String(value.featureState))) {
    throw new Error("Expected the native public API Key list receipt.");
  }
  const hasKey = value.apiKeys.some((entry: unknown) => typeof entry === "object" && entry !== null && "name" in entry && entry.name === name);
  const hasSecret = value.apiKeys.some((entry: unknown) => typeof entry === "object" && entry !== null && "secret" in entry);
  if (!hasKey || hasSecret) {
    throw new Error("Native public API Key list did not preserve safe committed metadata.");
  }
}

function assertAdminApiAccessReceipt({ value, name }: { value: unknown; name: string }): void {
  if (typeof value !== "object" || value === null || !("keys" in value) || !Array.isArray(value.keys)) {
    throw new Error("Expected the native administration API access receipt.");
  }
  const key = value.keys.find((entry: unknown) => typeof entry === "object" && entry !== null && "name" in entry && entry.name === name);
  if (!key || value.keys.some((entry: unknown) => typeof entry === "object" && entry !== null && "secret" in entry)) {
    throw new Error("Native administration API access receipt did not preserve safe key metadata.");
  }
  if (!("featureState" in value) || typeof value.featureState !== "string" || !("grants" in value) || !Array.isArray(value.grants)
    || !("scopeNames" in value) || !Array.isArray(value.scopeNames) || !("endpoints" in value) || typeof value.endpoints !== "object" || value.endpoints === null) {
    throw new Error("Native administration API access receipt did not preserve its DTO shape.");
  }
}

interface KeyRouteFailure {
  error?: unknown;
  failed: Promise<void>;
  signal(): void;
}
const keyRouteFailures = new WeakMap<Page, KeyRouteFailure>();

async function installOwnedKeyRoute({ page, handle }: { page: Page; handle: (route: Route) => Promise<void> }): Promise<void> {
  let signal!: () => void;
  const failed = new Promise<void>((resolve) => { signal = resolve; });
  const failure: KeyRouteFailure = { failed, signal };
  keyRouteFailures.set(page, failure);
  await page.route("**/*", async (route) => {
    try {
      if (failure.error) {
        await route.abort("failed");
        return;
      }
      await handle(route);
    } catch (error) {
      failure.error ??= error;
      failure.signal();
      // Preserve the first assertion even if the Page already closed or the route settled.
      await route.abort("failed").catch(() => {});
    }
  });
}

async function waitForOwnedKeyRoute({ page, waiting }: { page: Page; waiting: Promise<void> }): Promise<void> {
  const failure = keyRouteFailures.get(page);
  if (!failure) {
    await waiting;
    return;
  }
  await Promise.race([waiting, failure.failed.then(() => { throw failure.error; })]);
}

async function finishOwnedKeyRoutes(page: Page): Promise<void> {
  const failure = keyRouteFailures.get(page);
  try {
    await page.unrouteAll({ behavior: "wait" });
  } finally {
    keyRouteFailures.delete(page);
    if (failure?.error) {
      throw failure.error;
    }
  }
}

async function selectAccountKeyExpiry({ page, draft }: { page: Page; draft: Locator }): Promise<number> {
  const days = API_KEY_EXPIRY_DAY_OPTIONS[0];
  if (!days) {
    throw new Error("Expected a configured bounded API key expiry choice");
  }
  const translate = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Settings.ApiKeys" });
  const label = translate("expiryDays", { days });
  await clickHydratedLocator(draft.getByRole("combobox", { name: copy.expiryLabel, exact: true }));
  await clickHydratedLocator(page.getByRole("option", { name: label, exact: true }));
  expect(await draft.getByRole("combobox", { name: copy.expiryLabel, exact: true }).textContent()).toBe(label);
  return days;
}
