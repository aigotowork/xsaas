/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Bind frozen AUTH-01–AUTH-05, AUTH-08 and AUTH-11 to native lifecycles on real D1. */
import { eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";

import { SESSION_COOKIE_NAME, SITE_URL } from "@xsaas/app/config/constants.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { bannedEmailTable, userTable } from "@xsaas/app/db/schema.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/schemas/authentication/password.schema.ts";
import { getCurrentSessionForCookie } from "./helpers/session-probe";

const delivery = vi.hoisted(() => ({ verification: vi.fn(), reset: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/communications/email.ts", () => ({
  createApplicationEmailService: () => ({ transactional: {
    sendVerificationEmail: delivery.verification,
    sendPasswordResetEmail: delivery.reset,
  } }),
}));
vi.mock("@xsaas/saas-cloudflare/runtime/validate-captcha.ts", () => ({ validateTurnstileToken: async () => true }));

const PASSWORD = "p".repeat(PASSWORD_MIN_LENGTH);
const NEXT_PASSWORD = "n".repeat(PASSWORD_MIN_LENGTH);

beforeEach(() => {
  vi.clearAllMocks();
});

test("AUTH-01–03: signup, verification, hydration and a new login retain one identity and personal workspace", async () => {
  const account = await registerAccount();
  const db = getDB();
  expect(await db.query.promotionRegistrationTable.findMany({ where: { userId: account.userId } }))
    .toMatchObject([{ method: "password", verifiedAt: null }]);
  expect(await db.query.authSessionTable.findMany({ where: { userId: account.userId } })).toHaveLength(0);
  expect(await db.query.teamTable.findMany({ where: { personalOwnerId: account.userId } })).toHaveLength(0);

  const verified = await callNative({ path: `/verify-email?${new URLSearchParams({ token: account.token })}` });
  expect(verified.status).toBe(200);
  const cookie = sessionCookie(verified);
  const identity = await getCurrentSessionForCookie(cookie);
  expect(identity?.userId).toBe(account.userId);
  const personal = await db.query.teamTable.findMany({ where: { personalOwnerId: account.userId } });
  expect(personal).toHaveLength(1);
  expect(identity?.selectedTeam).toBe(personal[0]?.id);
  const firstFacts = await readFirstFacts(account.userId);
  expect(firstFacts.verifiedAt).toBeTypeOf("number");
  expect(firstFacts.emailVerifiedAt).toBeInstanceOf(Date);

  const signedOut = await callNative({ path: "/sign-out", body: {}, cookie });
  expect(signedOut.status).toBe(200);
  expect(await (await callNative({ path: "/get-session", cookie })).json()).toBeNull();

  const signedIn = await signIn(account.email);
  expect((await getCurrentSessionForCookie(sessionCookie(signedIn)))?.selectedTeam).toBe(personal[0]?.id);
  expect(await db.query.teamTable.findMany({ where: { personalOwnerId: account.userId } })).toEqual(personal);
  expect(await readFirstFacts(account.userId)).toEqual(firstFacts);
  expect(await db.query.promotionRegistrationTable.findMany({ where: { userId: account.userId } })).toHaveLength(1);
});

test("AUTH-02: repeated verification preserves the first verification and registration facts", async () => {
  const account = await registerAccount();
  const path = `/verify-email?${new URLSearchParams({ token: account.token })}`;
  expect((await callNative({ path })).status).toBe(200);
  const firstFacts = await readFirstFacts(account.userId);
  expect((await callNative({ path })).status).toBe(200);
  expect(await readFirstFacts(account.userId)).toEqual(firstFacts);
  expect(await getDB().query.promotionRegistrationTable.findMany({ where: { userId: account.userId } })).toHaveLength(1);
});

test("AUTH-04: native recovery replaces the password, consumes proof and revokes previous sessions without replacing the workspace", async () => {
  const account = await registerAccount();
  const verified = await callNative({ path: `/verify-email?${new URLSearchParams({ token: account.token })}` });
  expect(verified.status).toBe(200);
  const firstCookie = sessionCookie(verified);
  await getCurrentSessionForCookie(firstCookie);
  const secondCookie = sessionCookie(await signIn(account.email));
  const db = getDB();
  expect(await db.query.authSessionTable.findMany({ where: { userId: account.userId } })).toHaveLength(2);
  const personal = await db.query.teamTable.findMany({ where: { personalOwnerId: account.userId } });
  const memberships = await db.query.teamMembershipTable.findMany({ where: { userId: account.userId } });
  const firstFacts = await readFirstFacts(account.userId);

  const requested = await callNative({ path: "/request-password-reset", body: { email: account.email, captchaToken: "local-captcha" } });
  expect(requested.status).toBe(200);
  expect(delivery.reset).toHaveBeenCalledTimes(1);
  const token = delivery.reset.mock.lastCall?.[0]?.resetToken as string | undefined;
  expect(Boolean(token)).toBe(true);
  const reset = await callNative({ path: "/reset-password", body: { token, newPassword: NEXT_PASSWORD } });
  expect(reset.status).toBe(200);
  expect(await db.query.authSessionTable.findMany({ where: { userId: account.userId } })).toHaveLength(0);
  for (const cookie of [firstCookie, secondCookie]) {
    expect(await (await callNative({ path: "/get-session", cookie })).json()).toBeNull();
  }
  expect((await callNative({ path: "/reset-password", body: { token, newPassword: PASSWORD } })).ok).toBe(false);
  expect((await callNative({ path: "/sign-in/email", body: { email: account.email, password: PASSWORD } })).status).toBe(401);
  const signedIn = await callNative({ path: "/sign-in/email", body: { email: account.email, password: NEXT_PASSWORD } });
  expect(signedIn.status).toBe(200);
  expect((await getCurrentSessionForCookie(sessionCookie(signedIn)))?.userId).toBe(account.userId);
  expect(await readFirstFacts(account.userId)).toEqual(firstFacts);
  expect(await db.query.teamTable.findMany({ where: { personalOwnerId: account.userId } })).toEqual(personal);
  expect(await db.query.teamMembershipTable.findMany({ where: { userId: account.userId } })).toEqual(memberships);
});

test("AUTH-05: recovery requests give unknown and suspended identities the same success without email", async () => {
  const account = await registerAccount();
  await getDB().update(userTable).set({ bannedAt: new Date() }).where(eq(userTable.id, account.userId));
  const unknownEmail = `absent-${crypto.randomUUID()}@example.com`;
  const unknown = await callNative({ path: "/request-password-reset", body: { email: unknownEmail, captchaToken: "local-captcha" } });
  const suspended = await callNative({ path: "/request-password-reset", body: { email: account.email, captchaToken: "local-captcha" } });
  expect(unknown.status).toBe(200);
  expect(suspended.status).toBe(unknown.status);
  expect(await suspended.json()).toEqual(await unknown.json());
  expect(delivery.reset).not.toHaveBeenCalled();
  expect(await getDB().query.userTable.findFirst({ where: { email: unknownEmail } })).toBeUndefined();
  expect((await getDB().query.userTable.findFirst({ where: { id: account.userId } }))?.bannedAt).toBeInstanceOf(Date);
  expect(await getDB().query.authSessionTable.findMany({ where: { userId: account.userId } })).toHaveLength(0);
});

test("AUTH-08: self-service lists native sessions and revokes one device while retaining the current device and identity", async () => {
  const account = await registerAccount();
  const verified = await callNative({ path: `/verify-email?${new URLSearchParams({ token: account.token })}` });
  expect(verified.status).toBe(200);
  const firstCookie = sessionCookie(verified);
  const firstSession = await getCurrentSessionForCookie(firstCookie);
  const secondCookie = sessionCookie(await signIn(account.email));
  const secondSession = await getCurrentSessionForCookie(secondCookie);
  const firstFacts = await readFirstFacts(account.userId);
  const sessions = await callNative({ path: "/list-sessions", cookie: firstCookie });
  expect(sessions.status).toBe(200);
  const listed = await sessions.json() as { id: string }[];
  expect(listed.map((session) => session.id).sort()).toEqual([firstSession!.id, secondSession!.id].sort());
  const secondStored = await getDB().query.authSessionTable.findFirst({ where: { id: secondSession!.id } });
  const revoked = await callNative({ path: "/revoke-session", body: { token: secondStored!.token }, cookie: firstCookie });
  expect(revoked.status).toBe(200);
  expect(await (await callNative({ path: "/get-session", cookie: secondCookie })).json()).toBeNull();
  expect((await getCurrentSessionForCookie(firstCookie))?.id).toBe(firstSession!.id);
  expect(await readFirstFacts(account.userId)).toEqual(firstFacts);
  expect(await getDB().query.accountTable.findMany({ where: { userId: account.userId } })).toHaveLength(1);
});

test("AUTH-11: a registration restriction leaves an existing verified account able to sign in", async () => {
  const account = await registerAccount();
  expect((await callNative({ path: `/verify-email?${new URLSearchParams({ token: account.token })}` })).status).toBe(200);
  await getDB().insert(bannedEmailTable).values({ kind: "email", value: account.email, pattern: account.email });
  const signedIn = await signIn(account.email);
  expect((await getCurrentSessionForCookie(sessionCookie(signedIn)))?.userId).toBe(account.userId);
  expect((await getDB().query.userTable.findFirst({ where: { id: account.userId } }))?.bannedAt).toBeNull();
  expect(await getDB().query.promotionRegistrationTable.findMany({ where: { userId: account.userId } })).toHaveLength(1);
});

async function registerAccount() {
  const email = `lifecycle-${crypto.randomUUID()}@example.com`;
  const response = await callNative({ path: "/sign-up/email", body: {
    email, password: PASSWORD, name: "Lifecycle Account", firstName: "Lifecycle", lastName: "Account",
    preferredLocale: DEFAULT_LOCALE, captchaToken: "local-captcha",
  } });
  expect(response.status).toBe(200);
  const data = await response.json() as { user: { id: string } };
  const token = delivery.verification.mock.lastCall?.[0]?.verificationToken as string | undefined;
  expect(Boolean(token)).toBe(true);
  return { email, userId: data.user.id, token: token! };
}

async function signIn(email: string): Promise<Response> {
  const response = await callNative({ path: "/sign-in/email", body: { email, password: PASSWORD } });
  expect(response.status).toBe(200);
  return response;
}

async function readFirstFacts(userId: string) {
  const db = getDB();
  const [registration, user] = await Promise.all([
    db.query.promotionRegistrationTable.findFirst({ where: { userId } }),
    db.query.userTable.findFirst({ where: { id: userId } }),
  ]);
  expect(registration).toBeDefined();
  return {
    registrationId: registration!.registrationId, method: registration!.method, registeredAt: registration!.registeredAt,
    verifiedAt: registration!.verifiedAt, offers: registration!.offersJson, emailVerifiedAt: user!.emailVerifiedAt,
  };
}

function sessionCookie(response: Response): string {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(`${SESSION_COOKIE_NAME}=`));
  expect(Boolean(cookie)).toBe(true);
  return cookie!.split(";")[0];
}

function callNative({ path, body, cookie }: { path: string; body?: object; cookie?: string }): Promise<Response> {
  return createApplicationAuth().handler(new Request(new URL(`/api/auth${path}`, SITE_URL), {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", origin: SITE_URL, ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }));
}
