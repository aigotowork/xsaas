/** @aiPurpose Pin credential requirements while importing only the pure operation metadata seam. */
import { expect, test } from "vitest";
import { ADMIN_SECURITY_SCHEME_BEARER, API_SECURITY_SCHEME_BEARER, API_SECURITY_SCHEME_OAUTH2, securityForAdminScope, securityForScope } from "./openapi-metadata";

test("unscoped public operations still require either public credential scheme", () => {
  expect(API_SECURITY_SCHEME_BEARER).toBe("apiKey");
  expect(API_SECURITY_SCHEME_OAUTH2).toBe("oauth2");
  expect(securityForScope()).toStrictEqual([
    { [API_SECURITY_SCHEME_BEARER]: [] },
    { [API_SECURITY_SCHEME_OAUTH2]: [] },
  ]);
});

test.each(["admin:read", "admin:write"] as const)("internal operation scope %s uses only the separate admin scheme", (scope) => {
  expect(ADMIN_SECURITY_SCHEME_BEARER).toBe("adminApiKey");
  expect(securityForAdminScope(scope)).toStrictEqual([
    { [ADMIN_SECURITY_SCHEME_BEARER]: [scope] },
  ]);
});
