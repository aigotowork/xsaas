import { beforeEach, expect, test, vi } from "vitest";

import { ADMIN_API_OPENAPI_PATH } from "@xsaas/app/config/constants.ts";
import { INTERNAL_API_DOCUMENT_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/contracts.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { BearerPrincipalResolver } from "@xsaas/saas-server/modules/oauth/index.ts";
import { adminOpenApiBearerResponse, adminOpenApiCookieResponse } from "./openapi-endpoint";

const { cookieSession, documentResponse } = vi.hoisted(() => ({ cookieSession: vi.fn(), documentResponse: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: vi.fn() }));
vi.mock("@xsaas/saas-cloudflare/runtime/rate-limit.ts", () => ({ checkRateLimit: vi.fn(), resetRateLimit: vi.fn() }));
vi.mock("@xsaas/saas-server/runtime/http/admin/generated-document.ts", () => ({ adminApiDocumentResponse: documentResponse }));

beforeEach(() => {
  vi.resetAllMocks();
  documentResponse.mockImplementation(() => Response.json({ openapi: "3.1.1" }, {
    headers: { "cache-control": INTERNAL_API_DOCUMENT_CACHE_CONTROL },
  }));
});

test("the cookie door uses native Request facts and still rechecks the live admin role", async () => {
  const request = new Request(`https://example.test${ADMIN_API_OPENAPI_PATH}`);
  const identity = adminIdentity();
  cookieSession.mockResolvedValue({ userId: "cookie-admin" });
  identity.isLiveAdmin.mockResolvedValue(true);

  const response = await adminOpenApiCookieResponse({ request, identity, readCookieSession: cookieSession });

  expect(response.status).toBe(200);
  expect(cookieSession).toHaveBeenCalledExactlyOnceWith({ headers: request.headers });
  expect(identity.isLiveAdmin).toHaveBeenCalledExactlyOnceWith({ userId: "cookie-admin" });
  expect(documentResponse).toHaveBeenCalledOnce();
});

test.each([
  { session: null, live: true, status: 401 },
  { session: { userId: "demoted" }, live: false, status: 403 },
])("the cookie door preserves the unadvertised $status refusal", async ({ session, live, status }) => {
  const request = new Request(`https://example.test${ADMIN_API_OPENAPI_PATH}`);
  const identity = adminIdentity();
  cookieSession.mockResolvedValue(session);
  identity.isLiveAdmin.mockResolvedValue(live);

  const response = await adminOpenApiCookieResponse({ request, identity, readCookieSession: cookieSession });

  expect(response.status).toBe(status);
  expect(response.headers.get("www-authenticate")).toBeNull();
  expect(response.headers.get("cache-control")).toBe(INTERNAL_API_DOCUMENT_CACHE_CONTROL);
  expect(documentResponse).not.toHaveBeenCalled();
  if (!session) {
    expect(identity.isLiveAdmin).not.toHaveBeenCalled();
  }
});

test("a write-only bearer is resolved by the supplied callback and passed unchanged to live identity", async () => {
  const principal: ApiPrincipal = {
    kind: "api-key", keyId: "key-1", userId: "user-1", scopes: ["admin:write"],
    user: {} as ApiPrincipal["user"], teams: [], audience: { type: "personal" },
  };
  const resolveBearerPrincipal = vi.fn<BearerPrincipalResolver>().mockResolvedValue(principal);
  const identity = adminIdentity();
  const props = { credentialKind: "api-key" };
  const response = await adminOpenApiBearerResponse({
    props, request: new Request(`https://example.test${ADMIN_API_OPENAPI_PATH}`), identity, resolveBearerPrincipal,
  });

  expect(response.status).toBe(200);
  expect(resolveBearerPrincipal).toHaveBeenCalledExactlyOnceWith(props);
  expect(identity.assertAnyPrincipal).toHaveBeenCalledExactlyOnceWith({ principal });
  expect(identity.isLiveAdmin).not.toHaveBeenCalled();
  expect(documentResponse).toHaveBeenCalledTimes(1);
  expect(response.headers.get("cache-control")).toBe(INTERNAL_API_DOCUMENT_CACHE_CONTROL);
});

test.each([
  { failure: null, status: 401, code: "NOT_AUTHORIZED" },
  { failure: new ActionError("SERVICE_UNAVAILABLE", "Credential state unavailable."), status: 503, code: "SERVICE_UNAVAILABLE" },
])("a resolver refusal returns $status without identity or document work", async ({ failure, status, code }) => {
  const identity = adminIdentity();
  const resolveBearerPrincipal = vi.fn<BearerPrincipalResolver>();
  if (failure) {
    resolveBearerPrincipal.mockRejectedValue(failure);
  } else {
    resolveBearerPrincipal.mockResolvedValue(null);
  }
  const response = await adminOpenApiBearerResponse({
    props: {}, request: new Request(`https://example.test${ADMIN_API_OPENAPI_PATH}`), identity, resolveBearerPrincipal,
  });

  expect(response.status).toBe(status);
  expect(await response.json()).toMatchObject({ status, code });
  expect(response.headers.get("cache-control")).toBe(INTERNAL_API_DOCUMENT_CACHE_CONTROL);
  expect(response.headers.get("www-authenticate")).toBeNull();
  expect(identity.assertAnyPrincipal).not.toHaveBeenCalled();
  expect(documentResponse).not.toHaveBeenCalled();
});

test("a live identity refusal preserves the unadvertised 403 response", async () => {
  const identity = adminIdentity();
  identity.assertAnyPrincipal.mockRejectedValue(new ActionError("FORBIDDEN", "Not authorized."));
  const principal: ApiPrincipal = {
    kind: "oauth-grant", clientId: "client-1", userId: "user-1", scopes: ["admin:read"],
    user: {} as ApiPrincipal["user"], teams: [], audience: { type: "personal" },
  };
  const response = await adminOpenApiBearerResponse({
    props: {}, request: new Request(`https://example.test${ADMIN_API_OPENAPI_PATH}`), identity,
    resolveBearerPrincipal: vi.fn<BearerPrincipalResolver>().mockResolvedValue(principal),
  });

  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
  expect(response.headers.get("cache-control")).toBe(INTERNAL_API_DOCUMENT_CACHE_CONTROL);
  expect(response.headers.get("www-authenticate")).toBeNull();
  expect(documentResponse).not.toHaveBeenCalled();
});

function adminIdentity() {
  return {
    assertAnyPrincipal: vi.fn<AdminIdentity["assertAnyPrincipal"]>().mockImplementation(async ({ principal }) => {
      if (!principal) {
        throw new Error("The bearer door must supply its principal.");
      }
      return principal;
    }),
    assertPrincipal: vi.fn<AdminIdentity["assertPrincipal"]>(),
    isLiveAdmin: vi.fn<AdminIdentity["isLiveAdmin"]>(),
  };
}
