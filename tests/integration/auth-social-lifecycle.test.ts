/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Bind AUTH-06 to native provider callbacks and explicit linking using local transport only. */
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";

import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { resolveConfig } from "@xsaas/app/config/resolve.ts";
import { SESSION_COOKIE_NAME, SITE_URL } from "@xsaas/app/config/constants.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/schemas/authentication/password.schema.ts";
import { getCurrentSessionForCookie } from "./helpers/session-probe";

const fixture = vi.hoisted(() => ({ email: "", providerId: 0, nonce: undefined as string | undefined, verification: vi.fn() }));
vi.mock("@xsaas/app/config/server.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/app/config/server.ts")>(),
  getServerConfig: () => resolveConfig({ environment: {
    AUTH_SECRET: "local-social-lifecycle-fixture-secret-32",
    GOOGLE_CLIENT_ID: "local-google-client",
    GOOGLE_CLIENT_SECRET: "local-google-secret",
    FEATURE_GOOGLE_LOGIN_ENABLED: "true",
    GITHUB_CLIENT_ID: "local-github-client",
    GITHUB_CLIENT_SECRET: "local-github-secret",
    FEATURE_GITHUB_LOGIN_ENABLED: "true",
    OIDC_ISSUER_URL: "https://local-idp.example.test",
    OIDC_PROVIDER_ID: "local-oidc", OIDC_PROVIDER_NAME: "Local SSO",
    OIDC_CLIENT_ID: "local-oidc-client", OIDC_CLIENT_SECRET: "local-oidc-secret",
    FEATURE_OIDC_LOGIN_ENABLED: "true",
  } }),
}));
vi.mock("@xsaas/saas-server/composition/communications/email.ts", () => ({
  createApplicationEmailService: () => ({ transactional: {
    sendVerificationEmail: fixture.verification, sendPasswordResetEmail: vi.fn(),
  } }),
}));
vi.mock("@xsaas/saas-cloudflare/runtime/validate-captcha.ts", () => ({ validateTurnstileToken: async () => true }));

const PROVIDERS = [
  { provider: "google", method: "google" },
  { provider: "github", method: "github" },
  { provider: "local-oidc", method: "oidc" },
] as const;
const KEY_ID = "local-provider-fixture-key";
let signingKey: CryptoKey;
let publicKey: JsonWebKey;

beforeAll(async () => {
  const keys = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  signingKey = keys.privateKey;
  publicKey = await crypto.subtle.exportKey("jwk", keys.publicKey);
});

beforeEach(() => {
  vi.clearAllMocks();
  fixture.email = `social-${crypto.randomUUID()}@example.com`;
  fixture.providerId += 1;
  fixture.nonce = undefined;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.href === "https://github.com/login/oauth/access_token") {
      return Response.json({ access_token: "isolated-provider-token", token_type: "bearer", scope: "read:user,user:email" });
    }
    if (url.href === "https://oauth2.googleapis.com/token" || url.href === "https://local-idp.example.test/token") {
      const google = url.hostname === "oauth2.googleapis.com";
      return Response.json({
        access_token: "isolated-provider-token", token_type: "Bearer", expires_in: 3600,
        id_token: await signLocalIdentity({ issuer: google ? "https://accounts.google.com" : "https://local-idp.example.test",
          audience: google ? "local-google-client" : "local-oidc-client" }),
      });
    }
    if (url.href === "https://local-idp.example.test/.well-known/openid-configuration") {
      return Response.json({
        issuer: "https://local-idp.example.test", authorization_endpoint: "https://local-idp.example.test/authorize",
        token_endpoint: "https://local-idp.example.test/token", userinfo_endpoint: "https://local-idp.example.test/userinfo",
        jwks_uri: "https://local-idp.example.test/jwks", id_token_signing_alg_values_supported: ["RS256"],
        response_types_supported: ["code"], subject_types_supported: ["public"],
      });
    }
    if (url.href === "https://www.googleapis.com/oauth2/v3/certs" || url.href === "https://local-idp.example.test/jwks") {
      return Response.json({ keys: [{ ...publicKey, kid: KEY_ID, alg: "RS256", use: "sig" }] });
    }
    if (url.href === "https://api.github.com/user") {
      return Response.json({ id: fixture.providerId, login: "local-social-account", name: "Local Social", email: fixture.email, avatar_url: null });
    }
    if (url.href === "https://api.github.com/user/emails") {
      return Response.json([{ email: fixture.email, primary: true, verified: true }]);
    }
    throw new Error(`No local provider fixture for ${url.origin}${url.pathname}`);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each(PROVIDERS)("AUTH-06: $provider signup and returning login retain one native identity, registration and workspace", async ({ provider, method }) => {
  const created = await completeProviderCallback({ path: "/sign-in/social", provider });
  const db = getDB();
  const user = await db.query.userTable.findFirst({ where: { email: fixture.email } });
  expect(user).toMatchObject({ emailVerified: true });
  const firstSession = await getCurrentSessionForCookie(sessionCookie(created));
  expect(firstSession?.userId).toBe(user!.id);
  const registration = await db.query.promotionRegistrationTable.findMany({ where: { userId: user!.id } });
  expect(registration).toMatchObject([{ method, verifiedAt: expect.any(Number) }]);
  expect(registration).toHaveLength(1);
  const personal = await db.query.teamTable.findMany({ where: { personalOwnerId: user!.id } });
  expect(personal).toHaveLength(1);
  expect((await callNative({ path: "/sign-out", body: {}, cookie: sessionCookie(created) })).status).toBe(200);

  const returned = await completeProviderCallback({ path: "/sign-in/social", provider });
  expect((await getCurrentSessionForCookie(sessionCookie(returned)))?.selectedTeam).toBe(personal[0].id);
  const after = await db.query.promotionRegistrationTable.findMany({ where: { userId: user!.id } });
  expect(after.map(({ registrationId, method, registeredAt, verifiedAt }) => ({ registrationId, method, registeredAt, verifiedAt })))
    .toEqual(registration.map(({ registrationId, method, registeredAt, verifiedAt }) => ({ registrationId, method, registeredAt, verifiedAt })));
  expect(await db.query.accountTable.findMany({ where: { userId: user!.id } })).toHaveLength(1);
  expect(await db.query.teamTable.findMany({ where: { personalOwnerId: user!.id } })).toEqual(personal);
});

test.each(PROVIDERS)("AUTH-06: explicit $provider linking preserves password registration and later signs into the same account", async ({ provider }) => {
  const registered = await callNative({ path: "/sign-up/email", body: {
    email: fixture.email, password: "p".repeat(PASSWORD_MIN_LENGTH), name: "Local Social", captchaToken: "local-captcha",
  } });
  expect(registered.status).toBe(200);
  const account = await registered.json() as { user: { id: string } };
  const token = fixture.verification.mock.lastCall?.[0]?.verificationToken as string | undefined;
  expect(Boolean(token)).toBe(true);
  const verified = await callNative({ path: `/verify-email?${new URLSearchParams({ token: token! })}` });
  expect(verified.status).toBe(200);
  const cookie = sessionCookie(verified);
  const identityBefore = await getCurrentSessionForCookie(cookie);
  const registrationBefore = await getDB().query.promotionRegistrationTable.findFirst({ where: { userId: account.user.id } });

  await completeProviderCallback({ path: "/link-social", provider, cookie });
  const accounts = await getDB().query.accountTable.findMany({ where: { userId: account.user.id } });
  expect(accounts.map((entry) => entry.providerId).sort()).toEqual(["credential", provider].sort());
  expect(await getDB().query.userTable.findMany({ where: { email: fixture.email } })).toHaveLength(1);
  expect((await callNative({ path: "/sign-out", body: {}, cookie })).status).toBe(200);

  const social = await completeProviderCallback({ path: "/sign-in/social", provider });
  const identityAfter = await getCurrentSessionForCookie(sessionCookie(social));
  expect(identityAfter?.userId).toBe(account.user.id);
  expect(identityAfter?.selectedTeam).toBe(identityBefore?.selectedTeam);
  const registrations = await getDB().query.promotionRegistrationTable.findMany({ where: { userId: account.user.id } });
  expect(registrations).toHaveLength(1);
  expect(registrations[0]).toMatchObject({
    registrationId: registrationBefore!.registrationId, method: "password",
    registeredAt: registrationBefore!.registeredAt, verifiedAt: registrationBefore!.verifiedAt,
  });
});

async function completeProviderCallback({ path, provider, cookie }: { path: "/sign-in/social" | "/link-social"; provider: string; cookie?: string }): Promise<Response> {
  const started = await callNative({ path, cookie, body: { provider, callbackURL: `${SITE_URL}/settings/security`, disableRedirect: true } });
  expect(started.status).toBe(200);
  const { url } = await started.json() as { url: string };
  const authorization = new URL(url);
  const state = authorization.searchParams.get("state");
  fixture.nonce = authorization.searchParams.get("nonce") ?? undefined;
  expect(Boolean(state)).toBe(true);
  const stateCookies = started.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  const callback = await callNative({
    path: `/callback/${provider}?${new URLSearchParams({ state: state!, code: "isolated-authorization-code" })}`,
    cookie: [cookie, stateCookies].filter(Boolean).join("; "),
  });
  expect(callback.status).toBe(302);
  expect(new URL(callback.headers.get("location")!, SITE_URL).pathname).toBe("/settings/security");
  return callback;
}

async function signLocalIdentity({ issuer, audience }: { issuer: string; audience: string }): Promise<string> {
  const encoder = new TextEncoder();
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "RS256", kid: KEY_ID, typ: "JWT" })));
  const payload = base64Url(encoder.encode(JSON.stringify({
    iss: issuer, aud: audience, sub: String(fixture.providerId), email: fixture.email, email_verified: true,
    name: "Local Social", iat: issuedAt, exp: issuedAt + 3600, nonce: fixture.nonce,
  })));
  const input = `${header}.${payload}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", signingKey, encoder.encode(input));
  return `${input}.${base64Url(new Uint8Array(signature))}`;
}

function base64Url(value: Uint8Array): string {
  return btoa(String.fromCharCode(...value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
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
