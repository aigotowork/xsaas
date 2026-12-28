/** @aiPurpose Pin incoming method presence independently from configured channel availability. */
import { expect, test } from "vitest";
import { selectAdminAuthenticationMethods } from "./methods";

test("password, social, named OIDC and Passkeys have independent presence", () => {
  const methods = selectAdminAuthenticationMethods({
    accounts: [{ providerId: "credential", passwordSet: true }, { providerId: "google", passwordSet: false },
      { providerId: "work-sso", passwordSet: false }],
    providers: [{ id: "google", name: "Google", type: "social" }, { id: "github", name: "GitHub", type: "social" },
      { id: "work-sso", name: "Work SSO", type: "oidc" }],
    passkeyCount: 2,
  });
  expect(methods.map(({ id, count, available }) => ({ id, count, available }))).toEqual([
    { id: "credential", count: 1, available: true }, { id: "google", count: 1, available: true },
    { id: "github", count: 0, available: true }, { id: "work-sso", count: 1, available: true },
    { id: "passkey", count: 2, available: true },
  ]);
  expect(methods.find((method) => method.id === "work-sso")).toMatchObject({ name: "Work SSO", providerType: "oidc" });
});

test("paused or removed provider links remain visible without claiming channel availability", () => {
  const methods = selectAdminAuthenticationMethods({
    accounts: [{ providerId: "google", passwordSet: false }, { providerId: "retired-oidc", passwordSet: false }], providers: [], passkeyCount: 0,
  });
  expect(methods.find((method) => method.id === "google")).toMatchObject({ count: 1, available: false });
  expect(methods.find((method) => method.id === "retired-oidc")).toMatchObject({ count: 1, available: false, name: "retired-oidc", providerType: null });
});

test("a credential row without a password does not establish a password method", () => {
  const methods = selectAdminAuthenticationMethods({ accounts: [{ providerId: "credential", passwordSet: false }], providers: [], passkeyCount: 1 });
  expect(methods.find((method) => method.id === "credential")?.count).toBe(0);
  expect(methods.find((method) => method.id === "passkey")?.count).toBe(1);
  expect(methods.find((method) => method.id === "google")?.count).toBe(0);
});

test("the projection never spreads account fields into the browser contract", () => {
  const accounts = [{ providerId: "credential", passwordSet: true, password: "private-password", accessToken: "private-access-token", accountId: "private-subject" }];
  const output = JSON.stringify(selectAdminAuthenticationMethods({ accounts, providers: [], passkeyCount: 0 }));
  expect(output).not.toContain("private-");
  expect(output).not.toContain("passwordSet");
});
