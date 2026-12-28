/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Exercise native authentication admission, email proof and authoritative sessions against real D1. */
import { eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";

import { AUTH_SESSION_PRESENT_COOKIE_NAME, SESSION_COOKIE_NAME, SITE_URL } from "@xsaas/app/config/constants.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { bannedEmailTable, passKeyCredentialTable, userTable } from "@xsaas/app/db/schema.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/schemas/authentication/password.schema.ts";

const runtime = vi.hoisted(() => ({ verification: vi.fn(), reset: vi.fn(), captcha: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/communications/email.ts", () => ({
  createApplicationEmailService: () => ({ transactional: { sendVerificationEmail: runtime.verification, sendPasswordResetEmail: runtime.reset } }),
}));
vi.mock("@xsaas/saas-cloudflare/runtime/validate-captcha.ts", () => ({ validateTurnstileToken: runtime.captcha }));

const PASSWORD = "p".repeat(PASSWORD_MIN_LENGTH);

beforeEach(() => {
  vi.clearAllMocks();
  runtime.captcha.mockResolvedValue(true);
});

test("raw signup persists a credential account and cannot create a session before verification", async () => {
  const account = await registerAccount();
  const user = await getDB().query.userTable.findFirst({ where: { id: account.userId } });
  expect(user).toMatchObject({ email: account.email, emailVerified: false, emailVerifiedAt: null, preferredLocale: DEFAULT_LOCALE });
  const credential = await getDB().query.accountTable.findFirst({ where: { userId: account.userId, providerId: "credential" } });
  expect(credential?.password).toBeTruthy();
  expect(credential?.password).not.toBe(PASSWORD);
  expect(await getDB().query.authSessionTable.findFirst({ where: { userId: account.userId } })).toBeUndefined();
  expect(cookieHeader(account.response)).not.toContain(`${SESSION_COOKIE_NAME}=`);
  const signIn = await callNative({ path: "/sign-in/email", body: { email: account.email, password: PASSWORD } });
  expect(signIn.status).toBe(403);
  expect(await signIn.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
});

test("raw email verification stamps canonical proof and sets native session plus non-authoritative hint", async () => {
  const account = await registerAccount();
  const response = await verifyAccount(account.token);
  expect(response.status).toBe(200);
  const user = await getDB().query.userTable.findFirst({ where: { id: account.userId } });
  expect(user?.emailVerified).toBe(true);
  expect(user?.emailVerifiedAt).toBeInstanceOf(Date);
  const cookies = cookieHeader(response);
  expect(cookies).toContain(`${SESSION_COOKIE_NAME}=`);
  expect(cookies).toContain(`${AUTH_SESSION_PRESENT_COOKIE_NAME}=1`);
  const sessionResponse = await callNative({ path: "/get-session", cookie: cookies });
  expect(await sessionResponse.json()).toMatchObject({ user: { id: account.userId, emailVerified: true } });
});

test("password sign-in remains available when the verified account also has a passkey", async () => {
  const account = await registerAccount();
  await verifyAccount(account.token);
  await getDB().insert(passKeyCredentialTable).values({
    userId: account.userId, credentialID: crypto.randomUUID(), publicKey: "test-public-key",
    counter: 0, deviceType: "singleDevice", backedUp: false,
  });
  const response = await callNative({ path: "/sign-in/email", body: { email: account.email, password: PASSWORD } });
  expect(response.status).toBe(200);
  expect(cookieHeader(response)).toContain(`${SESSION_COOKIE_NAME}=`);
});

test("a ban revokes live native sessions and refuses verified credentials without minting another", async () => {
  const account = await registerAccount();
  const signedIn = await verifyAccount(account.token);
  await getDB().update(userTable).set({ bannedAt: new Date() }).where(eq(userTable.id, account.userId));
  const refusedSession = await callNative({ path: "/get-session", cookie: cookieHeader(signedIn) });
  expect(refusedSession.status).toBe(403);
  expect(await refusedSession.json()).toMatchObject({ code: "ACCOUNT_BANNED" });
  expect(await getDB().query.authSessionTable.findFirst({ where: { userId: account.userId } })).toBeUndefined();
  const wrongPassword = await callNative({ path: "/sign-in/email", body: { email: account.email, password: "wrong-password" } });
  expect(wrongPassword.status).toBe(401);
  const refusedLogin = await callNative({ path: "/sign-in/email", body: { email: account.email, password: PASSWORD } });
  expect(refusedLogin.status).toBe(403);
  expect(await refusedLogin.json()).toMatchObject({ code: "ACCOUNT_BANNED" });
});

test("a ban after signup prevents verification and auto sign-in", async () => {
  const account = await registerAccount();
  await getDB().update(userTable).set({ bannedAt: new Date() }).where(eq(userTable.id, account.userId));
  const response = await verifyAccount(account.token);
  expect(response.status).toBe(403);
  expect((await getDB().query.userTable.findFirst({ where: { id: account.userId } }))?.emailVerified).toBe(false);
  expect(await getDB().query.authSessionTable.findFirst({ where: { userId: account.userId } })).toBeUndefined();
});

test("a forged presence hint cannot authenticate and sign-out clears both cookies", async () => {
  const anonymous = await callNative({ path: "/get-session", cookie: `${AUTH_SESSION_PRESENT_COOKIE_NAME}=1` });
  expect(anonymous.status).toBe(200);
  expect(await anonymous.json()).toBeNull();
  const account = await registerAccount();
  const signedIn = await verifyAccount(account.token);
  const response = await callNative({ path: "/sign-out", body: {}, cookie: cookieHeader(signedIn) });
  expect(response.status).toBe(200);
  const clearedCookies = response.headers.getSetCookie();
  expect(clearedCookies.some((cookie) => cookie.includes(`${AUTH_SESSION_PRESENT_COOKIE_NAME}=`) && cookie.includes("Max-Age=0"))).toBe(true);
  expect(clearedCookies.some((cookie) => cookie.includes(`${SESSION_COOKIE_NAME}=`) && cookie.includes("Max-Age=0"))).toBe(true);
  const afterSignOut = await callNative({ path: "/get-session", cookie: cookieHeader(signedIn) });
  expect(await afterSignOut.json()).toBeNull();
});

test("raw signup requires a valid CAPTCHA", async () => {
  runtime.captcha.mockResolvedValue(false);
  const response = await callNative({
    path: "/sign-up/email", body: registrationBody(),
  });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: "INVALID_CAPTCHA" });
  expect(runtime.verification).not.toHaveBeenCalled();
});

test("raw signup applies the registration blocklist", async () => {
  const body = registrationBody();
  await getDB().insert(bannedEmailTable).values({ kind: "email", value: body.email, pattern: body.email });
  const response = await callNative({ path: "/sign-up/email", body });
  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ code: "EMAIL_BLOCKED" });
  expect(await getDB().query.userTable.findFirst({ where: { email: body.email } })).toBeUndefined();
});

test("raw verification rejects altered proof without creating a session", async () => {
  const account = await registerAccount();
  const response = await verifyAccount(`${account.token}altered`);
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ code: "INVALID_TOKEN" });
  expect(await getDB().query.authSessionTable.findFirst({ where: { userId: account.userId } })).toBeUndefined();
});

async function registerAccount() {
  const body = registrationBody();
  const response = await callNative({ path: "/sign-up/email", body });
  const data = await response.clone().json() as { user: { id: string } };
  expect({ status: response.status, data }).toMatchObject({ status: 200, data: { user: { id: expect.any(String) } } });
  const token = runtime.verification.mock.lastCall?.[0]?.verificationToken as string | undefined;
  expect(token).toBeTruthy();
  return { response, userId: data.user.id, email: body.email, token: token! };
}

function registrationBody() {
  return { email: `native-${crypto.randomUUID()}@example.com`, password: PASSWORD, name: "Native Account", firstName: "Native", lastName: "Account", preferredLocale: DEFAULT_LOCALE, captchaToken: "valid-captcha" };
}

function verifyAccount(token: string): Promise<Response> {
  return callNative({ path: `/verify-email?${new URLSearchParams({ token })}` });
}

function cookieHeader(response: Response): string {
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
}

function callNative({ path, body, cookie, headers }: { path: string; body?: object; cookie?: string; headers?: Record<string, string> }): Promise<Response> {
  return createApplicationAuth().handler(new Request(new URL(`/api/auth${path}`, SITE_URL), {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", origin: SITE_URL, ...(cookie ? { cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  }));
}
