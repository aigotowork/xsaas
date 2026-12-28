/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Exercise actual selected native auth and D1, including HTTP and internal API refusal. */
import { eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { accountTable, authSessionTable, userTable } from "@xsaas/app/db/schema.ts";
import { SESSION_COOKIE_NAME, SITE_URL } from "@xsaas/app/config/constants.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { createAuthServer } from "@xsaas/saas-server/composition/identity/auth-server.ts";
import { hashPassword, verifyPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import { RATE_LIMITS, type consumeRateLimit } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import type { resetRateLimit } from "@xsaas/saas-cloudflare/runtime/rate-limit.ts";

const PASSWORD = "password";

test("unselected registration, recovery, verification and profile writes refuse through both native entries", async () => {
  const auth = createApplicationAuth();
  const email = `${crypto.randomUUID()}@example.test`;
  const signup = { email, password: PASSWORD, name: "Unselected registration" };
  const unavailable = { body: { code: "AUTH_CAPABILITY_UNAVAILABLE" } };
  await expect(auth.api.signUpEmail({ body: signup })).rejects.toMatchObject(unavailable);
  await expect(auth.api.requestPasswordReset({ body: { email } })).rejects.toMatchObject(unavailable);
  await expect(auth.api.verifyEmail({ query: { token: "unselected-proof" } })).rejects.toMatchObject(unavailable);
  await expect(auth.api.updateUser({ body: { name: "Unselected edit" } })).rejects.toMatchObject(unavailable);
  for (const entry of [
    { path: "/sign-up/email", body: signup },
    { path: "/request-password-reset", body: { email } },
    { path: "/verify-email?token=unselected-proof" },
    { path: "/update-user", body: { name: "Unselected edit" } },
  ]) {
    const response = await callNative(entry);
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "AUTH_CAPABILITY_UNAVAILABLE" });
  }
  expect(await getDB().query.userTable.findFirst({ where: { email } })).toBeUndefined();
});

test("selected passwords persist native sessions, reject stale cookies after a ban and honor sign-out", async () => {
  const user = await provision();
  const response = await callNative({ path: "/sign-in/email", body: { email: user.email, password: PASSWORD } });
  expect(response.status).toBe(200);
  const cookie = sessionCookie(response);
  expect(cookie).toContain(`${SESSION_COOKIE_NAME}=`);
  expect(await createApplicationAuth().api.getSession({ headers: new Headers({ cookie }) })).toMatchObject({ user: { id: user.id } });
  expect(await getDB().query.authSessionTable.findMany({ where: { userId: user.id } })).toHaveLength(1);
  await getDB().update(userTable).set({ bannedAt: new Date() }).where(eq(userTable.id, user.id));
  await expect(createApplicationAuth().api.getSession({ headers: new Headers({ cookie }) })).rejects.toMatchObject({ body: { code: "ACCOUNT_BANNED" } });
  expect(await getDB().query.authSessionTable.findMany({ where: { userId: user.id } })).toHaveLength(0);
  await getDB().update(userTable).set({ bannedAt: null }).where(eq(userTable.id, user.id));
  const signedIn = await callNative({ path: "/sign-in/email", body: { email: user.email, password: PASSWORD } });
  expect(signedIn.status).toBe(200);
  const newCookie = sessionCookie(signedIn);
  expect((await callNative({ path: "/sign-out", body: {}, cookie: newCookie })).status).toBe(200);
  expect(await createApplicationAuth().api.getSession({ headers: new Headers({ cookie: newCookie }) })).toBeNull();
});

test("unverified and suspended stored accounts cannot acquire native sessions", async () => {
  for (const state of [{ emailVerified: false }, { bannedAt: new Date() }]) {
    const user = await provision(state);
    const response = await callNative({ path: "/sign-in/email", body: { email: user.email, password: PASSWORD } });
    expect(response.status).toBe(403);
    expect(await getDB().query.authSessionTable.findMany({ where: { userId: user.id } })).toEqual([]);
  }
});

test("native internal password calls consume both throttles and a different secret, cookie name or origin cannot reuse the session", async () => {
  const user = await provision();
  const consume = vi.fn<typeof consumeRateLimit>().mockResolvedValue(null);
  const reset = vi.fn<typeof resetRateLimit>().mockResolvedValue(undefined);
  const config = getServerConfig();
  const dependencies = {
    mode: "password-session" as const, db: getDB(), stripeWebhookPlugin: null,
    config, passwords: { hashPassword, verifyPassword }, throttles: { consume, reset },
    now: () => new Date(), newRequestKey: () => crypto.randomUUID(),
  };
  const auth = createAuthServer(dependencies);
  const signedIn = await auth.api.signInEmail({ body: { email: user.email, password: PASSWORD }, asResponse: true });
  expect(signedIn.status).toBe(200);
  expect(consume.mock.calls.map(([input]) => input.identifier)).toEqual([RATE_LIMITS.SIGN_IN.identifier, RATE_LIMITS.SIGN_IN_ACCOUNT.identifier]);
  const cookie = sessionCookie(signedIn);
  const otherSecret = createAuthServer({ ...dependencies, config: { ...config, auth: { ...config.auth, secret: `${config.auth.secret}-other` } } });
  expect(await otherSecret.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
  const otherCookie = cookie.replace(SESSION_COOKIE_NAME, "sibling_session");
  expect(await auth.api.getSession({ headers: new Headers({ cookie: otherCookie }) })).toBeNull();
  const foreign = await callNative({ path: "/sign-in/email", body: { email: user.email, password: PASSWORD }, origin: "https://foreign.invalid" });
  expect(foreign.status).toBe(403);
  expect(await getDB().select().from(authSessionTable).where(eq(authSessionTable.userId, user.id))).toHaveLength(1);
});

async function provision({ emailVerified = true, bannedAt = null }: { emailVerified?: boolean; bannedAt?: Date | null } = {}) {
  const db = getDB();
  const [user] = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.test`, emailVerified, emailVerifiedAt: emailVerified ? new Date() : null, bannedAt }).returning();
  if (!user?.email) {
    throw new Error("The credential fixture requires a persisted email.");
  }
  await db.insert(accountTable).values({ userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword({ password: PASSWORD }) });
  return { ...user, email: user.email };
}

function callNative({ path, body, cookie, origin = new URL(SITE_URL).origin }: { path: string; body?: object; cookie?: string; origin?: string }) {
  return createApplicationAuth().handler(new Request(new URL(`/api/auth${path}`, SITE_URL), {
    method: body ? "POST" : "GET", headers: { "content-type": "application/json", origin, ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }));
}

function sessionCookie(response: Response): string {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(`${SESSION_COOKIE_NAME}=`) || value.startsWith(`__Secure-${SESSION_COOKIE_NAME}=`));
  expect(cookie).toBeDefined();
  return cookie!.split(";")[0];
}
