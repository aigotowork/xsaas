import { App } from "antd";
import type { UseFormReturn } from "react-hook-form";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import type { AdminCustomerApiKey } from "@xsaas/saas-server/modules/account/administration/index.ts";
import type { RevokeCustomerApiKeyInput } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { RevokeCustomerApiKeyDialog } from "./revoke-customer-api-key-dialog";

interface Callbacks {
  onError?: (result: { error: { serverError: { message: string; code: string } }; input: RevokeCustomerApiKeyInput }) => unknown;
  onSuccess?: (result: { data: { success: true; userId: string; teamId: string | null } | undefined; input: RevokeCustomerApiKeyInput }) => unknown;
}
const mocks = vi.hoisted(() => ({
  callbacks: null as Callbacks | null,
  form: null as UseFormReturn<RevokeCustomerApiKeyInput> | null,
  execute: vi.fn(), pending: false,
}));
vi.mock("@xsaas/app/generated/browser/administration.ts", () => ({ revokeCustomerApiKeyAction: vi.fn() }));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@xsaas/saas-client/runtime/action.ts", () => ({ useAction: (_action: unknown, callbacks: Callbacks) => {
  mocks.callbacks = callbacks;
  return { execute: mocks.execute, isPending: mocks.pending };
} }));
vi.mock("react-hook-form", async (original) => {
  const actual = await original<typeof import("react-hook-form")>();
  return { ...actual, useForm: (options: Parameters<typeof actual.useForm<RevokeCustomerApiKeyInput>>[0]) => {
    const form = actual.useForm<RevokeCustomerApiKeyInput>(options);
    mocks.form = form;
    return form;
  } };
});

const apiKey: AdminCustomerApiKey = {
  rowId: "key", id: "key", name: "Incident client", keyPrefix: "fixture_", last4: "tail", userId: "owner",
  ownerLabel: null, teamId: "workspace", teamLabel: null, scopes: [], createdAt: null, lastUsedAt: null,
  expiresAt: null, revokedAt: null, status: "active",
};

beforeEach(() => { mocks.callbacks = null; mocks.form = null; mocks.execute.mockReset(); mocks.pending = false; });

test("keeps the selected owner/key and reason after an error, and closes only for confirmed success", async () => {
  const onCancel = vi.fn();
  const onRevoked = vi.fn();
  renderToStaticMarkup(<AppIntlProvider locale="en" messages={await loadCatalog("en")}><App>
    <RevokeCustomerApiKeyDialog apiKey={apiKey} onCancel={onCancel} onRevoked={onRevoked} />
  </App></AppIntlProvider>);
  const callbacks = mocks.callbacks;
  const form = mocks.form;
  expect(callbacks).not.toBeNull();
  expect(form).not.toBeNull();
  if (!callbacks || !form) {
    throw new Error("Revoke form was not initialized");
  }
  const reset = vi.spyOn(form, "reset");
  const input = { userId: "owner", keyId: "key", reason: "Security incident draft" };
  await callbacks.onError?.({ error: { serverError: { message: "Unable to confirm", code: "SERVICE_UNAVAILABLE" } }, input });
  expect(reset).not.toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
  expect(onRevoked).not.toHaveBeenCalled();
  await callbacks.onSuccess?.({ data: undefined, input });
  expect(onRevoked).not.toHaveBeenCalled();
  await callbacks.onSuccess?.({ data: { success: true, userId: "owner", teamId: "workspace" }, input });
  expect(onRevoked).toHaveBeenCalledOnce();
});
