/** @aiPurpose Regress accessible simultaneous billing forms without executing staff mutations during SSR. */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { App, ConfigProvider } from "antd";
import { expect, test, vi } from "vitest";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import type { PackageDefinition, WalletDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { GrantForm } from "../grant-form";
import { AdjustmentForm } from "../adjustment-form";
import { RevokeGrantForm } from "../recovery-form";
import { BillingHistoryFilters } from "../history-filters";

const actions = vi.hoisted(() => ({
  idle: vi.fn(() => {
    throw new Error("Unexpected staff mutation during SSR");
  }),
}));
vi.mock("@xsaas/app/generated/browser/admin-billing.ts", () => ({
  executeBillingGrantAction: actions.idle,
  previewBillingGrantAction: actions.idle,
  adjustBillingCreditsAction: actions.idle,
  revokeBillingGrantAction: actions.idle,
}));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a>,
  useRouter: () => ({ push: vi.fn() }),
}));

const packageFixture: PackageDefinition = { id: "fixture-package", revision: 2, name: "<Fixed package>", kind: "package", effects: [] };
const walletFixture: WalletDefinition = { id: "fixture-wallet", revision: 3, name: "<Fixed wallet>", kind: "credit_wallet", scope: { kind: "workspace" }, unit: { id: "fixture-unit", maximum: 1000 }, consumption: "earliest_expiry_first" };
const now = Date.parse("2026-11-01T05:30:00Z");

test.each(LOCALES)("preserves independent labeled fields, fixed references and request keys in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const target = { workspaceId: "fixture-workspace", resource: { kind: "project", id: "fixture-resource" } };
  const html = renderToStaticMarkup(
    <AppIntlProvider locale={locale} messages={messages}>
      <ConfigProvider><App>
        <BillingHistoryFilters workspaceId={target.workspaceId} input={{ view: "fulfillments", status: "blocked", from: now, until: now + 60_000, cursor: "previous-history-cursor" }} />
        <GrantForm target={target} packages={[packageFixture]} initialRequestKey="grant-request" now={now} />
        <AdjustmentForm target={target} wallets={[walletFixture]} initialRequestKey="adjustment-request" />
        <RevokeGrantForm target={target} grantId="fixture-grant" initialRequestKey="revoke-request" />
      </App></ConfigProvider>
    </AppIntlProvider>,
  );
  const labels = [...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)].map((match) => match[1]);
  expect(labels.length).toBeGreaterThan(10);
  expect(new Set(labels).size).toBe(labels.length);
  for (const id of labels) {
    expect(html.split(`id="${id}"`).length - 1).toBe(1);
  }
  const comboboxes = [...html.matchAll(/<input\b[^>]*role="combobox"[^>]*>/g)].map((match) => match[0]);
  for (const name of [messages.Client.Admin.Billing.package, messages.Client.Admin.Billing.wallet]) {
    expect(comboboxes.filter((input) => input.includes(`aria-label="${name}"`))).toHaveLength(1);
  }
  expect(html.match(/<form\b/g)).toHaveLength(4);
  expect(html.match(/method="post"/g)).toHaveLength(4);
  for (const key of ["grant-request", "adjustment-request", "revoke-request"]) {
    expect(html).toContain(`value="${key}"`);
  }
  expect(html).toContain('value="2026-11-01T05:30"');
  expect(html).toContain('value="fixture-resource"');
  expect(html).toContain('value="2026-11-01T05:31"');
  expect(html).not.toContain('value="previous-history-cursor"');
  expect(html).toContain("&lt;Fixed package&gt;");
  expect(html).toContain("&lt;Fixed wallet&gt;");
  expect(html).not.toContain("Client.Admin.Billing.");
  expect(actions.idle).not.toHaveBeenCalled();
}, 20_000);
