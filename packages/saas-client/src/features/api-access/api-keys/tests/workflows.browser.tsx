/** @aiPurpose Exercise the real form/dialog state with deterministic server-action responses. */
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { page, server, userEvent } from "vitest/browser";
import { createTranslator } from "use-intl/core";
import { Toaster, toast } from "sonner";

import { createApiKeyAction, updateApiKeyAction, revokeApiKeyAction } from "@xsaas/app/generated/browser/api-keys.ts";
import { FeatureValidationProvider } from "@xsaas/saas-client/runtime/feature-validation-provider.tsx";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { ENABLED_LOCALES, DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { MAX_API_KEYS_PER_USER } from "@xsaas/app/config/constants.ts";
import { projectApiScopeResources } from "@xsaas/saas-server/runtime/operation/scope-summary.ts";
import type { ApiKeyFeatureAvailability, PublicApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { apiKeySchema } from "@xsaas/saas-server/modules/api/schemas/api-keys.schema.ts";
import { ApiKeysManager } from "@xsaas/saas-client/features/api-access/api-keys/api-keys-manager.tsx";
import "@xsaas/ui/index.css";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@xsaas/app/generated/browser/api-keys.ts", () => ({
  createApiKeyAction: vi.fn(), updateApiKeyAction: vi.fn(), revokeApiKeyAction: vi.fn(),
}));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({ useRouter: () => ({ refresh }), Link: ({ children, ...props }: { children: ReactNode; href: string }) => <a {...props}>{children}</a> }));
vi.mock("@xsaas/saas-client/features/shared/agent-connection/connect-agent-guide.tsx", () => ({ ConnectAgentGuide: () => null }));
vi.mock("@xsaas/saas-client/features/shared/agent-connection/highlighted-code.tsx", () => ({ HighlightedCode: ({ code }: { code: string }) => <code>{code}</code> }));

const key: PublicApiKeySummary = {
  id: "key-fixture", name: "Reporting tool", keyPrefix: "fixture_", last4: "1234", scopes: ["members:read"],
  teamId: null, createdAt: new Date("2026-01-01"), lastUsedAt: null, expiresAt: null,
};
const keyDto = { ...key, createdAt: key.createdAt.toISOString(), lastUsedAt: null, expiresAt: null } satisfies z.output<typeof apiKeySchema>;
const secret = "fixture-secret-shown-once";
let root: Root;
let host: HTMLDivElement;
let originalTheme: string | null;

beforeEach(() => {
  vi.clearAllMocks();
  originalTheme = document.documentElement.getAttribute("class");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  toast.dismiss();
  root.unmount();
  host.remove();
  if (originalTheme === null) {
    document.documentElement.removeAttribute("class");
  } else {
    document.documentElement.setAttribute("class", originalTheme);
  }
});

async function mount({ locale = DEFAULT_LOCALE, keys = [], featureState = "enabled", teamId, theme = "light", onCommitted }: {
  locale?: Locale; keys?: PublicApiKeySummary[]; featureState?: ApiKeyFeatureAvailability; teamId?: string;
  theme?: "light" | "dark";
  onCommitted?: (key: PublicApiKeySummary) => void;
} = {}) {
  const messages = await loadCatalog(locale);
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.classList.toggle("light", theme === "light");
  flushSync(() => root.render(<AppIntlProvider locale={locale} messages={messages}>
    <FeatureValidationProvider><ApiKeysManager apiKeys={keys} featureState={featureState} teamId={teamId} teamName={teamId ? "Workspace fixture" : undefined} onCommitted={onCommitted} />
    </FeatureValidationProvider><Toaster theme={theme} richColors closeButton position="top-right" expand />
  </AppIntlProvider>));
  return createTranslator({ locale, messages, namespace: "Client.Settings.ApiKeys" });
}

async function assertNoHorizontalOverflow() {
  const dialog = document.querySelector('[role="dialog"]');
  if (dialog) {
    // Measure the settled native popup, after its opening slide/zoom has completed.
    await expect.poll(() => dialog.getAnimations().every((animation) => !animation.pending && animation.playState !== "running")).toBe(true);
  }
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  if (dialog) {
    const bounds = dialog.getBoundingClientRect();
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(window.innerWidth);
    expect(bounds.height).toBeLessThanOrEqual(window.innerHeight);
  }
}

test.each(ENABLED_LOCALES)("AK-U03 matrix uses independent keyboard grants and filters team audience in %s", async (locale) => {
  const teamId = "team-fixture";
  const t = await mount({ locale, teamId, theme: locale === "es" ? "dark" : "light" });
  await page.getByRole("button", { name: t("createButton"), exact: true }).click();
  const dialog = page.getByRole("dialog");
  const resources = projectApiScopeResources({ teamId });
  expect(dialog.element().querySelectorAll('[role="checkbox"]')).toHaveLength(resources.flatMap((resource) => resource.actions).length);
  const resource = (await loadCatalog(locale)).Client.ApiScopeSummary.resources.members;
  const read = dialog.getByRole("checkbox", { name: t("readResource", { resource }), exact: true });
  const write = dialog.getByRole("checkbox", { name: t("writeResource", { resource }), exact: true });
  read.element().focus();
  await userEvent.keyboard(" ");
  await expect.element(read).toBeChecked();
  await expect.element(write).not.toBeChecked();
  expect(dialog.element().querySelectorAll('[role="checkbox"][aria-checked="true"]')).toHaveLength(1);
  write.element().focus();
  await userEvent.keyboard(" ");
  await expect.element(read).toBeChecked();
  await expect.element(write).toBeChecked();
  read.element().focus();
  await userEvent.keyboard(" ");
  await expect.element(read).not.toBeChecked();
  await expect.element(write).toBeChecked();
  await expect.element(dialog.getByText(t("unsupportedAction"), { exact: true })).toBeVisible();
  await assertNoHorizontalOverflow();
});

test.for([
  { locale: "en", theme: "dark", failure: "denied" },
  { locale: "es", theme: "light", failure: "unavailable" },
  { locale: "zh", theme: "dark", failure: "denied" },
] as const)("AK-U01 Clipboard $failure retains the one-time secret in $locale/$theme", async ({ locale, theme, failure }) => {
  const t = await mount({ locale, theme });
  const common = (await loadCatalog(locale)).Client.Common;
  vi.mocked(createApiKeyAction).mockResolvedValue({ data: { secret, key: keyDto } });
  await page.getByRole("button", { name: t("createButton"), exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: t("nameLabel") }).fill(key.name);
  await dialog.getByRole("checkbox").first().click();
  await dialog.getByRole("button", { name: t("createButton"), exact: true }).click();
  await expect.element(dialog.getByRole("heading", { name: t("secretTitle") })).toBeVisible();
  const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  const rejectedWrite = failure === "denied"
    ? vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new DOMException("Clipboard access denied", "NotAllowedError"))
    : undefined;
  if (failure === "unavailable") {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  }
  try {
    await dialog.getByRole("button", { name: t("copySecret"), exact: true }).click();
    await expect.element(page.getByText(common.copyFailed, { exact: true })).toBeVisible();
    await expect.element(dialog.getByText(secret, { exact: true })).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: common.copied, exact: true })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog.getByRole("button", { name: t("secretDone"), exact: true })).toBeVisible();
    await assertNoHorizontalOverflow();
    const bounds = dialog.element().getBoundingClientRect();
    if (server.config.name === "mobile") {
      // The narrow popup fills the viewport, so only desktop exposes an outside backdrop.
      expect(bounds.left).toBe(0);
      expect(bounds.top).toBe(0);
      expect(bounds.width).toBe(window.innerWidth);
      expect(bounds.height).toBe(window.innerHeight);
    } else {
      expect(bounds.left > 1 || bounds.top > 1).toBe(true);
      await userEvent.click(document.body, { position: { x: 1, y: 1 } });
    }
    await expect.element(dialog.getByText(secret, { exact: true })).toBeVisible();
    await assertNoHorizontalOverflow();
    expect(createApiKeyAction).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
    if (failure === "unavailable") {
      // Confirm manual saving while Clipboard is still absent.
      expect(dialog.getByText(secret, { exact: true }).element().textContent === secret).toBe(true);
      await dialog.getByRole("button", { name: t("secretDone"), exact: true }).click();
    }
  } finally {
    rejectedWrite?.mockRestore();
    if (failure === "unavailable") {
      if (clipboardDescriptor) {
        Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  }
  if (failure === "denied") {
    const copied = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    try {
      dialog.getByRole("button", { name: t("copySecret"), exact: true }).element().focus();
      await userEvent.keyboard("{Enter}");
      await expect.poll(() => copied.mock.calls[0]?.[0] === secret).toBe(true);
      await expect.element(dialog.getByRole("button", { name: common.copied, exact: true })).toBeVisible();
    } finally {
      copied.mockRestore();
    }
    await dialog.getByRole("button", { name: t("secretDone"), exact: true }).click();
  }
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  expect(document.body.textContent?.includes(secret)).toBe(false);
  expect(createApiKeyAction).toHaveBeenCalledTimes(1);
  expect(refresh).toHaveBeenCalledTimes(1);
});

test("sensitive grants require explicit selection and creation delivers the secret once", async () => {
  const onCommitted = vi.fn<(key: PublicApiKeySummary) => void>();
  const t = await mount({ onCommitted });
  const common = (await loadCatalog(DEFAULT_LOCALE)).Client.Common;
  const upstreamKey = { ...keyDto, secret: "unexpected-nested-secret" };
  vi.mocked(createApiKeyAction).mockResolvedValue({ data: { secret, key: upstreamKey } });
  await page.getByRole("button", { name: t("createButton"), exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: t("selectBusinessScopes") }).click();
  const resources = projectApiScopeResources();
  const expected = resources.filter((resource) => !resource.sensitive).flatMap((resource) => resource.actions.map((grant) => grant.scope));
  expect(dialog.element().querySelectorAll('[role="checkbox"][aria-checked="true"]')).toHaveLength(expected.length);
  await dialog.getByRole("textbox", { name: t("nameLabel") }).fill(key.name);
  await dialog.getByRole("button", { name: t("createButton"), exact: true }).click();
  await expect.element(dialog.getByRole("heading", { name: t("secretTitle") })).toBeVisible();
  expect(onCommitted).toHaveBeenCalledExactlyOnceWith(key);
  expect(Object.keys(onCommitted.mock.calls[0][0]).sort()).toEqual(Object.keys(key).sort());
  expect(JSON.stringify(onCommitted.mock.calls)).not.toContain(secret);
  expect(JSON.stringify(onCommitted.mock.calls)).not.toContain(upstreamKey.secret);
  expect(vi.mocked(createApiKeyAction).mock.calls[0]?.[0]).toEqual({ body: { name: key.name, scopes: expected, teamId: undefined, expiresInDays: 90 } });
  await userEvent.keyboard("{Escape}");
  await expect.element(dialog.getByRole("button", { name: t("secretDone") })).toBeVisible();
  const clipboard = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  try {
    dialog.getByRole("button", { name: t("copySecret") }).element().focus();
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => clipboard.mock.calls[0]?.[0]).toBe(secret);
  } finally {
    clipboard.mockRestore();
  }
  expect(location.href).not.toContain(secret);
  expect(JSON.stringify({ ...localStorage })).not.toContain(secret);
  expect(JSON.stringify({ ...sessionStorage })).not.toContain(secret);
  expect(refresh).not.toHaveBeenCalled();
  await dialog.getByRole("button", { name: t("secretDone") }).click();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  expect(document.body.textContent).not.toContain(secret);
  expect(createApiKeyAction).toHaveBeenCalledTimes(1);
  expect(refresh).toHaveBeenCalledTimes(1);
  for (const message of [common.copied, t("toastCreateSuccess")]) {
    const feedback = page.getByRole("listitem").filter({ has: page.getByText(message, { exact: true }) });
    await expect.element(feedback).toBeVisible();
    await feedback.getByRole("button", { name: "Close toast", exact: true }).click();
    await expect.element(feedback).not.toBeInTheDocument();
  }
  await page.getByRole("button", { name: t("createButton"), exact: true }).click();
  await expect.element(page.getByRole("dialog").getByRole("textbox", { name: t("nameLabel") })).toHaveValue("");
  expect(document.body.textContent).not.toContain(secret);
  expect(createApiKeyAction).toHaveBeenCalledTimes(1);
  expect(refresh).toHaveBeenCalledTimes(1);
});

test("failed creation preserves input and pending submission cannot dismiss", async () => {
  const onCommitted = vi.fn<(key: PublicApiKeySummary) => void>();
  const t = await mount({ teamId: "fixed-team", onCommitted });
  let complete!: (value: Awaited<ReturnType<typeof createApiKeyAction>>) => void;
  vi.mocked(createApiKeyAction).mockReturnValue(new Promise((resolve) => { complete = resolve; }));
  await page.getByRole("button", { name: t("createButton"), exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: t("nameLabel") }).fill("Preserved draft");
  await dialog.getByRole("checkbox").first().click();
  await dialog.getByRole("button", { name: t("createButton"), exact: true }).click();
  await expect.element(dialog.getByRole("button", { name: t("creating") })).toBeDisabled();
  await userEvent.keyboard("{Escape}");
  await expect.element(dialog).toBeVisible();
  complete({ serverError: { code: "PRECONDITION_FAILED", message: "Fixture capacity error" } });
  await expect.element(dialog.getByRole("alert")).toHaveTextContent("Fixture capacity error");
  expect(onCommitted).not.toHaveBeenCalled();
  await expect.element(dialog.getByRole("textbox", { name: t("nameLabel") })).toHaveValue("Preserved draft");
  expect(dialog.element().querySelectorAll('[role="checkbox"][aria-checked="true"]')).toHaveLength(1);
  expect(vi.mocked(createApiKeyAction).mock.calls[0]?.[0]?.body.teamId).toBe("fixed-team");
  vi.mocked(createApiKeyAction).mockResolvedValueOnce({ data: { secret, key: { ...keyDto, teamId: "fixed-team", name: "Preserved draft" } } });
  await dialog.getByRole("button", { name: t("createButton"), exact: true }).click();
  await expect.element(dialog.getByRole("heading", { name: t("secretTitle") })).toBeVisible();
  expect(onCommitted).toHaveBeenCalledExactlyOnceWith({ ...key, teamId: "fixed-team", name: "Preserved draft" });
  expect(vi.mocked(createApiKeyAction).mock.calls[1]?.[0]).toEqual(vi.mocked(createApiKeyAction).mock.calls[0]?.[0]);
});

test.each(["disabled", "unavailable"] as const)("%s blocks create/edit and still permits confirmed revoke with retained errors", async (featureState) => {
  const t = await mount({ featureState, keys: [key] });
  await expect.element(page.getByRole("button", { name: t("createButton"), exact: true })).toBeDisabled();
  await expect.element(page.getByRole("button", { name: t("editScopes") })).toBeDisabled();
  vi.mocked(revokeApiKeyAction).mockResolvedValueOnce({ serverError: { code: "NOT_FOUND", message: "Fixture revoke error" } }).mockResolvedValueOnce({ data: { success: true } });
  await page.getByRole("button", { name: t("revoke"), exact: true }).click();
  expect(revokeApiKeyAction).not.toHaveBeenCalled();
  const dialog = page.getByRole("dialog");
  await expect.element(dialog.getByText(t("revokeNamedDescription", { name: key.name }))).toBeVisible();
  await dialog.getByRole("button", { name: t("revoke"), exact: true }).click();
  await expect.element(dialog.getByRole("alert")).toHaveTextContent("Fixture revoke error");
  await expect.element(dialog.getByText(t("revokeNamedDescription", { name: key.name }))).toBeVisible();
  expect(vi.mocked(revokeApiKeyAction).mock.calls[0]?.[0]).toEqual({ params: { keyId: key.id } });
  await dialog.getByRole("button", { name: t("revoke"), exact: true }).click();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  expect(vi.mocked(revokeApiKeyAction).mock.calls[1]?.[0]).toEqual({ params: { keyId: key.id } });
});

test("editing sends the complete replacement and retains failed selections", async () => {
  const t = await mount({ keys: [key] });
  vi.mocked(updateApiKeyAction).mockResolvedValueOnce({ serverError: { code: "PRECONDITION_FAILED", message: "Fixture update error" } }).mockResolvedValueOnce({ data: { ...keyDto, scopes: ["members:write"] } });
  await page.getByRole("button", { name: t("editScopes") }).click();
  const dialog = page.getByRole("dialog");
  const scopes = await loadCatalog(DEFAULT_LOCALE);
  const resource = scopes.Client.ApiScopeSummary.resources.members;
  await dialog.getByRole("checkbox", { name: t("readResource", { resource }), exact: true }).click();
  await dialog.getByRole("checkbox", { name: t("writeResource", { resource }), exact: true }).click();
  await expect.element(dialog.getByRole("status")).toHaveTextContent(t("scopeChanges", { added: 1, removed: 1 }));
  await dialog.getByRole("button", { name: t("saveScopes") }).click();
  await expect.element(dialog.getByRole("alert")).toHaveTextContent("Fixture update error");
  await expect.element(dialog.getByRole("checkbox", { name: t("writeResource", { resource }), exact: true })).toBeChecked();
  await expect.element(dialog.getByRole("checkbox", { name: t("readResource", { resource }), exact: true })).not.toBeChecked();
  expect(vi.mocked(updateApiKeyAction).mock.calls[0]?.[0]).toEqual({ params: { keyId: key.id }, body: { scopes: ["members:write"] } });
  await dialog.getByRole("button", { name: t("saveScopes") }).click();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  expect(vi.mocked(updateApiKeyAction).mock.calls[1]?.[0]).toEqual({ params: { keyId: key.id }, body: { scopes: ["members:write"] } });
});

test("AK-U02 cancelling creation, editing and revocation submits no mutation", async () => {
  const t = await mount({ keys: [key] });
  const common = (await loadCatalog(DEFAULT_LOCALE)).Client.Common;
  await page.getByRole("button", { name: t("createButton"), exact: true }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: t("nameLabel") }).fill("Cancelled draft");
  await dialog.getByRole("checkbox").first().click();
  await dialog.getByRole("button", { name: common.cancel, exact: true }).click();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  await page.getByRole("button", { name: t("editScopes"), exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox").first().click();
  await dialog.getByRole("button", { name: common.cancel, exact: true }).click();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  await page.getByRole("button", { name: t("revoke"), exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: common.cancel, exact: true }).click();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  expect(createApiKeyAction).not.toHaveBeenCalled();
  expect(updateApiKeyAction).not.toHaveBeenCalled();
  expect(revokeApiKeyAction).not.toHaveBeenCalled();
  await expect.element(page.getByRole("heading", { name: key.name, exact: true })).toBeVisible();
});

test("empty and capacity states stay distinct", async () => {
  const t = await mount();
  await expect.element(page.getByText(t("emptyTitle"), { exact: true })).toBeVisible();
  await mount({ keys: Array.from({ length: MAX_API_KEYS_PER_USER }, (_, index) => ({ ...key, id: `fixture-${index}` })) });
  await expect.element(page.getByRole("button", { name: t("createButton"), exact: true })).toBeDisabled();
  await expect.element(page.getByText(t("capacityReached", { max: MAX_API_KEYS_PER_USER }), { exact: true })).toBeVisible();
  await assertNoHorizontalOverflow();
});

test("validation does not submit and never-expire requires explicit selection", async () => {
  const t = await mount();
  vi.mocked(createApiKeyAction).mockResolvedValue({ data: { secret, key: keyDto } });
  await page.getByRole("button", { name: t("createButton"), exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: t("createButton"), exact: true }).click();
  const messages = await loadCatalog(DEFAULT_LOCALE);
  await expect.element(dialog.getByText(messages.Client.Validation.apiKeyNameRequired, { exact: true })).toBeVisible();
  expect(createApiKeyAction).not.toHaveBeenCalled();
  await dialog.getByRole("textbox", { name: t("nameLabel") }).fill(key.name);
  await dialog.getByRole("checkbox").first().click();
  await dialog.getByRole("combobox", { name: t("expiryLabel") }).click();
  await page.getByRole("option", { name: t("expiryNever"), exact: true }).click();
  await dialog.getByRole("button", { name: t("createButton"), exact: true }).click();
  await expect.element(dialog.getByRole("heading", { name: t("secretTitle") })).toBeVisible();
  expect(vi.mocked(createApiKeyAction).mock.calls[0]?.[0]?.body.expiresInDays).toBeUndefined();
});
