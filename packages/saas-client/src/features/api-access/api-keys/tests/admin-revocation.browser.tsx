/** @aiPurpose Verify customer-key revocation from all three administration entry points. */
import { App } from "antd";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { createTranslator } from "use-intl/core";
import type { ReactNode } from "react";
import { revokeCustomerApiKeyAction } from "@xsaas/app/generated/browser/administration.ts";
import { UserApiKeys } from "@xsaas/saas-admin/features/_components/users/user-api-keys.tsx";
import { AdminTeamApiKeys } from "@xsaas/saas-admin/features/_components/teams/team-api-keys.tsx";
import { CustomerKeyWorkbench } from "@xsaas/saas-admin/features/api-keys/_components/customer-key-workbench.tsx";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { TEAM_KEY_SCOPES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { adminCustomerApiKeyQuerySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("@xsaas/app/generated/browser/administration.ts", () => ({ revokeCustomerApiKeyAction: vi.fn() }));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({
  Link: ({ children, ...props }: { children: ReactNode; href: string; className?: string }) => <a {...props}>{children}</a>,
  useRouter: () => ({ refresh, push: vi.fn() }),
}));

const key = {
  id: "admin-key-fixture", name: "Automation fixture", keyPrefix: "fixture_", last4: "tail", scopes: [...TEAM_KEY_SCOPES],
  createdAt: new Date("2026-01-01T00:00:00Z"), lastUsedAt: null, expiresAt: null,
};
const ownerId = "customer-owner-fixture";
const teamId = "customer-team-fixture";
let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.resetAllMocks();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

test.each(["user", "team", "workbench"] as const)("AK-P02 %s retains the reason and target until revocation is confirmed", async (entry) => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const t = createTranslator({ locale: DEFAULT_LOCALE, messages, namespace: "Client.Admin.CustomerApiKeys" });
  const ledger = createTranslator({ locale: DEFAULT_LOCALE, messages, namespace: "Client.Admin.Operations.KeyLedger" });
  const query = adminCustomerApiKeyQuerySchema.parse({});
  const surfaces = {
    user: <UserApiKeys userId={ownerId} apiKeys={[{ ...key, teamId, teamName: "Workspace fixture" }]} />,
    team: <AdminTeamApiKeys teamId={teamId} apiKeys={{ items: [{ ...key, ownerId, ownerEmail: "owner@example.test" }], hasMore: false }} />,
    workbench: <CustomerKeyWorkbench query={query} invalid={false} workspace={{
      items: [{ ...key, rowId: key.id, userId: ownerId, ownerLabel: "owner@example.test", teamId, teamLabel: "Workspace fixture", revokedAt: null, status: "active" }],
      totalCount: 1, page: 1, pageSize: query.pageSize, featureState: "enabled", audit: null,
    }} />,
  };
  flushSync(() => root.render(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><App>{surfaces[entry]}</App></AppIntlProvider>));
  const result = Promise.withResolvers<Awaited<ReturnType<typeof revokeCustomerApiKeyAction>>>();
  vi.mocked(revokeCustomerApiKeyAction)
    .mockResolvedValueOnce({ serverError: { code: "SERVICE_UNAVAILABLE", message: "Fixture unavailable" } })
    .mockReturnValueOnce(result.promise);
  await page.getByRole("button", { name: entry === "workbench" ? t("revoke") : ledger("revoke"), exact: true }).click();
  const dialog = page.getByRole("dialog");
  const reason = dialog.getByRole("textbox", { name: t("reason") });
  const confirm = dialog.getByRole("button").filter({ has: page.getByText(t("revoke"), { exact: true }) });
  await reason.fill("Replace retired integration");
  await confirm.click();
  await expect.element(dialog.getByRole("status")).toHaveTextContent("Fixture unavailable");
  await expect.element(reason).toHaveValue("Replace retired integration");
  expect(refresh).not.toHaveBeenCalled();
  expect(revokeCustomerApiKeyAction).toHaveBeenLastCalledWith({ userId: ownerId, keyId: key.id, reason: "Replace retired integration" });
  await confirm.click();
  await expect.element(reason).toBeDisabled();
  await expect.element(confirm).toBeDisabled();
  await expect.element(dialog.getByRole("button", { name: t("cancel"), exact: true })).toBeDisabled();
  expect(revokeCustomerApiKeyAction).toHaveBeenCalledTimes(2);
  result.resolve({ data: { success: true, userId: ownerId, teamId } });
  await expect.element(dialog).not.toBeInTheDocument();
  expect(refresh).toHaveBeenCalledTimes(1);
});
