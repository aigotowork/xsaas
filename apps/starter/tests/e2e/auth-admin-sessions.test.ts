/** @aiPurpose Bind AUTH-08 to staff identity diagnosis and selected native browser-session revocation. */
import { chromium, type BrowserContext } from "playwright";
import { expect, test } from "vitest";
import { clickHydratedLocator } from "./app-frame";
import { createVerifiedUserInLocalD1, DEFAULT_MESSAGES, SEEDED_ADMIN_EMAIL, SEEDED_USER_PASSWORD } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

const BASE_URL = getE2ERuntimeEnv().E2E_BASE_URL;
const TIMEOUT_MS = scaleE2ETimeout(15_000);
const DETAIL_COPY = DEFAULT_MESSAGES.Client.Admin.UserDetail;
const USERS_COPY = DEFAULT_MESSAGES.Client.Admin.Users;

test("AUTH-08: staff reads native methods and revokes one browser session while other access and workspace data survive", async () => {
  const label = crypto.randomUUID();
  const email = `staff-session-${label}@example.com`;
  await createVerifiedUserInLocalD1({ email });
  const userId = await queryLocalD1({ sql: `select id from user where email = ${sqlStringLiteral(email)};` });
  const keyId = `akey_fixture_${label}`;
  const now = Math.floor(Date.now() / 1000);
  const keyHash = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
  await queryLocalD1({ sql: `
    insert into auth_account (id, userId, accountId, providerId, createdAt, updatedAt)
    values (${sqlStringLiteral(`acct_fixture_${label}`)}, ${sqlStringLiteral(userId)}, ${sqlStringLiteral(label)}, 'github', ${now}, ${now});
    insert into api_key (id, userId, name, keyHash, keyPrefix, last4, scopes, createdAt, updatedAt, updateCounter)
    values (${sqlStringLiteral(keyId)}, ${sqlStringLiteral(userId)}, 'Isolated retention fixture', ${sqlStringLiteral(keyHash)}, 'fixture', '0000', '[]', ${now}, ${now}, 0);
  ` });

  const browser = await chromium.launch({ headless: true });
  try {
    const targetDevice = `Staff revocation target ${label}`;
    const retainedDevice = `Retained browser ${label}`;
    const targetContext = await browser.newContext({ userAgent: targetDevice });
    const retainedContext = await browser.newContext({ userAgent: retainedDevice });
    await passwordLogin({ context: targetContext, email });
    await passwordLogin({ context: retainedContext, email });
    const targetSession = await readNativeSession(targetContext);
    const retainedSession = await readNativeSession(retainedContext);
    expect(targetSession?.user.id).toBe(userId);
    expect(retainedSession?.user.id).toBe(userId);
    const targetPage = await targetContext.newPage();
    await targetPage.goto(new URL("/settings", BASE_URL).href);
    const workspaceBefore = await queryLocalD1({
      sql: `select id from team where personalOwnerId = ${sqlStringLiteral(userId)};`,
    });
    expect(workspaceBefore.length).toBeGreaterThan(0);
    const membershipsBefore = await queryLocalD1({
      sql: `select count(*) from team_membership where userId = ${sqlStringLiteral(userId)};`,
    });
    const sessionsBefore = await queryLocalD1({ sql: `select count(*) from auth_session where userId = ${sqlStringLiteral(userId)};` });
    expect(sessionsBefore).toBe("2");
    const accountsBefore = await queryLocalD1({
      sql: `select json_group_array(providerId) from (select providerId from auth_account where userId = ${sqlStringLiteral(userId)} order by providerId);`,
    });

    const adminContext = await browser.newContext();
    await passwordLogin({ context: adminContext, email: SEEDED_ADMIN_EMAIL });
    const page = await adminContext.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    page.setDefaultNavigationTimeout(TIMEOUT_MS);
    await page.goto(new URL(`/admin/users/${userId}`, BASE_URL).href);
    await page.getByText(DETAIL_COPY.authMethodsTitle, { exact: true }).waitFor({ state: "visible" });
    await page.getByText(USERS_COPY.password, { exact: true }).first().waitFor({ state: "visible" });
    await page.getByText("GitHub", { exact: true }).waitFor({ state: "visible" });
    await page.getByText(DETAIL_COPY.authSessionsTitle, { exact: true }).waitFor({ state: "visible" });
    const targetRow = page.getByRole("row").filter({ hasText: targetDevice });
    await targetRow.waitFor({ state: "visible" });
    await page.getByRole("row").filter({ hasText: retainedDevice }).waitFor({ state: "visible" });
    await clickHydratedLocator(page.getByRole("button").filter({
      has: page.getByText(DETAIL_COPY.authDiagnosticsTitle, { exact: true }),
    }));
    await page.getByText(DETAIL_COPY.authEvidenceLimits, { exact: true }).waitFor({ state: "visible" });
    await page.getByText(DETAIL_COPY.authEmailLimits, { exact: true }).waitFor({ state: "visible" });

    await clickHydratedLocator(targetRow.getByRole("button", { name: DETAIL_COPY.revoke, exact: true }));
    const confirmation = page.getByRole("dialog", { name: DETAIL_COPY.authSessionRevokeTitle, exact: true });
    await confirmation.waitFor({ state: "visible" });
    await clickHydratedLocator(confirmation.getByRole("button", { name: DETAIL_COPY.revoke, exact: true }));
    await confirmation.waitFor({ state: "hidden" });
    await page.getByText(DETAIL_COPY.authSessionRevoked, { exact: true }).first().waitFor({ state: "visible" });
    await targetRow.waitFor({ state: "hidden" });
    expect(await readNativeSession(targetContext)).toBeNull();
    expect((await readNativeSession(retainedContext))?.session.id).toBe(retainedSession?.session.id);
    expect(await queryLocalD1({ sql: `select count(*) from auth_session where userId = ${sqlStringLiteral(userId)};` })).toBe("1");
    expect(await queryLocalD1({
      sql: `select json_group_array(providerId) from (select providerId from auth_account where userId = ${sqlStringLiteral(userId)} order by providerId);`,
    })).toBe(accountsBefore);
    expect(await queryLocalD1({ sql: `select count(*) from api_key where id = ${sqlStringLiteral(keyId)} and revokedAt is null;` })).toBe("1");
    expect(await queryLocalD1({ sql: `select id from team where personalOwnerId = ${sqlStringLiteral(userId)};` })).toBe(workspaceBefore);
    expect(await queryLocalD1({ sql: `select count(*) from team_membership where userId = ${sqlStringLiteral(userId)};` })).toBe(membershipsBefore);
    expect((await readNativeSession(adminContext))?.user.email).toBe(SEEDED_ADMIN_EMAIL);
  } finally {
    await browser.close();
  }
}, scaleE2ETimeout(60_000));

async function passwordLogin({ context, email }: { context: BrowserContext; email: string }): Promise<void> {
  const response = await context.request.post(new URL("/api/auth/sign-in/email", BASE_URL).href, {
    headers: { origin: new URL(BASE_URL).origin }, data: { email, password: SEEDED_USER_PASSWORD },
  });
  expect(response.status()).toBe(200);
}

async function readNativeSession(context: BrowserContext): Promise<{ user: { id: string; email: string }; session: { id: string } } | null> {
  const response = await context.request.get(new URL("/api/auth/get-session", BASE_URL).href);
  expect(response.status()).toBe(200);
  return response.json();
}
