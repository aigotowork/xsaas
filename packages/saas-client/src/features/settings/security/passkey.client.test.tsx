import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Passkey } from "@better-auth/passkey";
import { beforeEach, expect, test, vi } from "vitest";

import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";

const runtime = vi.hoisted(() => ({
  busy: false,
  listPending: false,
  listError: null as object | null,
  passkeys: [] as Passkey[],
  copy: {} as Record<string, Record<string, string>>,
  clicks: [] as Array<() => Promise<void>>,
  confirm: null as (() => Promise<void>) | null,
  add: vi.fn(), remove: vi.fn(), signIn: vi.fn(), refetch: vi.fn(), navigate: vi.fn(),
  success: vi.fn(), error: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: () => [runtime.busy, (value: boolean) => { runtime.busy = value; }],
}));
vi.mock("@xsaas/saas-server/modules/identity/auth/client.ts", () => ({ authClient: {
  useListPasskeys: () => ({ data: runtime.passkeys, isPending: runtime.listPending, error: runtime.listError, refetch: runtime.refetch }),
  passkey: { addPasskey: runtime.add, deletePasskey: runtime.remove },
  signIn: { passkey: runtime.signIn },
} }));
vi.mock("@xsaas/i18n/client.ts", () => ({
  useLocale: () => DEFAULT_LOCALE,
  useMessages: ({ namespace }: { namespace: string }) => Object.fromEntries(
    Object.entries(runtime.copy[namespace]).map(([key, value]) => [key, () => value]),
  ),
}));
vi.mock("@xsaas/saas-client/hooks/use-navigate-after-auth.ts", () => ({ useNavigateAfterAuth: () => runtime.navigate }));
vi.mock("@xsaas/ui/components/actions/button.tsx", () => ({ Button: ({ onClick, ...props }: { onClick?: () => Promise<void> }) => {
  if (onClick) {
    runtime.clicks.push(onClick);
  }
  return createElement("button", { type: "button", ...props });
} }));
vi.mock("@xsaas/saas-client/components/confirm-destructive-dialog.tsx", () => ({ ConfirmDestructiveDialog: ({ onConfirm, triggerLabel }: { onConfirm: () => Promise<void>; triggerLabel: string }) => {
  runtime.confirm = onConfirm;
  return createElement("button", { type: "button" }, triggerLabel);
} }));
vi.mock("@xsaas/saas-client/components/client-relative-time.tsx", () => ({ ClientRelativeTime: () => null }));
vi.mock("sonner", () => ({ toast: { success: runtime.success, error: runtime.error } }));

const { PasskeysList } = await import("@xsaas/saas-client/features/settings/security/passkey.client.tsx");
const { PasskeyAuthenticationButton } = await import("@xsaas/saas-client/features/auth/sign-in/passkey-button.tsx");
const catalog = await loadCatalog(DEFAULT_LOCALE);
const security = catalog.Client.Settings.Security;
const signIn = catalog.Client.Auth.SignIn;

beforeEach(() => {
  vi.resetAllMocks();
  runtime.busy = false;
  runtime.listPending = false;
  runtime.listError = null;
  runtime.passkeys = [];
  runtime.clicks = [];
  runtime.confirm = null;
  runtime.copy = {
    "Client.Settings.Security": security,
    "Client.Auth.SignIn": Object.fromEntries(Object.entries(signIn).filter((entry): entry is [string, string] => typeof entry[1] === "string")),
  };
});

test("list loading and failures never appear as an empty credential list", () => {
  runtime.listPending = true;
  let markup = renderToStaticMarkup(<PasskeysList />);
  expect(markup).toContain(security.loadingPasskeys);
  expect(markup).not.toContain(security.emptyState);

  runtime.listPending = false;
  runtime.listError = { status: 503 };
  markup = renderToStaticMarkup(<PasskeysList />);
  expect(markup).toContain(security.errorLoadPasskeys);
  expect(markup).toContain(security.retry);
  expect(markup).not.toContain(security.emptyState);
});

test.each([
  ["LAST_AUTH_METHOD", "errorDeleteLastPasskey"],
  ["PASSKEY_LIMIT_REACHED", "errorPasskeyLimit"],
  ["SESSION_NOT_FRESH", "errorFreshSessionRequired"],
  ["EMAIL_NOT_VERIFIED", "errorEmailNotVerified"],
  ["ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED", "errorAlreadyRegistered"],
] as const)("native refusal %s is localized and does not report registration success", async (code, key) => {
  runtime.add.mockResolvedValue({ data: null, error: { code, message: "Raw provider failure" } });
  renderToStaticMarkup(<PasskeysList />);
  await runtime.clicks[0]();
  expect(runtime.error).toHaveBeenCalledWith(security[key]);
  expect(runtime.success).not.toHaveBeenCalled();
  expect(runtime.busy).toBe(false);
});

test("deletes the native row ID and leaves a rejected credential visible", async () => {
  runtime.passkeys = [{ id: "row-id", credentialID: "credential-id", userId: "owner", publicKey: "key", counter: 0, deviceType: "singleDevice", backedUp: false, name: "Work key", createdAt: new Date() }];
  runtime.remove.mockResolvedValue({ data: null, error: { code: "LAST_AUTH_METHOD" } });
  const markup = renderToStaticMarkup(<PasskeysList />);
  expect(markup).toContain("Work key");
  await runtime.confirm?.();
  expect(runtime.remove).toHaveBeenCalledWith({ id: "row-id" });
  expect(runtime.error).toHaveBeenCalledWith(security.errorDeleteLastPasskey);
  expect(runtime.success).not.toHaveBeenCalled();
  expect(renderToStaticMarkup(<PasskeysList />)).toContain("Work key");
});

test("a successful native passkey sign-in navigates only after a session exists", async () => {
  runtime.signIn.mockResolvedValue({ data: { session: { id: "session" }, user: { id: "owner", preferredLocale: DEFAULT_LOCALE } }, error: null });
  renderToStaticMarkup(<PasskeyAuthenticationButton redirectPath="/settings/security" />);
  await runtime.clicks[0]();
  expect(runtime.signIn).toHaveBeenCalledTimes(1);
  expect(runtime.navigate).toHaveBeenCalledWith({ redirectPath: "/settings/security", preferredLocale: DEFAULT_LOCALE });
  expect(runtime.success).toHaveBeenCalledWith(signIn.toastAuthSuccess);
});

test.each(["AUTH_CANCELLED", "ACCOUNT_BANNED"])("failed native sign-in %s stays on the form with localized feedback", async (code) => {
  runtime.signIn.mockResolvedValue({ data: null, error: { code, message: "Raw provider failure" } });
  renderToStaticMarkup(<PasskeyAuthenticationButton redirectPath="/dashboard" />);
  await runtime.clicks[0]();
  expect(runtime.navigate).not.toHaveBeenCalled();
  expect(runtime.error).toHaveBeenCalledWith(code === "ACCOUNT_BANNED" ? signIn.errorAccountSuspended : signIn.toastPasskeyAuthError);
  expect(runtime.busy).toBe(false);
});
