/** @aiPurpose Preserve safe configuration DTOs and URL section/legacy redirect behavior over native HTTP. */
import type { ComponentProps } from "react";
import { createMemoryRouter } from "react-router";
import { assert, beforeEach, describe, expect, test, vi } from "vitest";
import { selectRuntimeFeatures } from "@xsaas/app/config/features/selector.ts";
import { resolveConfig, resolveConfigDiagnostics } from "@xsaas/app/config/resolve.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { adminScreenInput } from "../../testing/screen-input.fixture";
import { renderAdmin } from "../../testing/render-admin.fixture";
import type { ConfigWorkspace } from "./_components/config-workspace";

const mocks = vi.hoisted(() => ({ read: vi.fn(), workspace: vi.fn<(_: ComponentProps<typeof ConfigWorkspace>) => null>(() => null) }));
vi.mock("@xsaas/app/generated/browser/client.ts", () => ({ browserActionClient: { getAdminConfig: mocks.read } }));
vi.mock("./_components/config-workspace", () => ({ ConfigWorkspace: mocks.workspace }));
import { loadScreen } from "./screen";
import { loadScreen as loadDebug } from "../debug/screen";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue({ diagnostics: resolveConfigDiagnostics({ environment: {} }), resources: [],
    features: selectRuntimeFeatures({ config: resolveConfig({ environment: {} }), overrides: [] }), history: [] });
});

describe("configuration screen", () => {
  test("forwards an admitted safe snapshot with cancellation and no service factories", async () => {
    const input = adminScreenInput();
    await renderAdmin({ children: await loadScreen(input) });
    expect(mocks.read).toHaveBeenCalledExactlyOnceWith({ includeOverrides: true }, { signal: input.signal });
    const props = mocks.workspace.mock.calls[0][0];
    expect(Object.keys(props).sort()).toEqual(["diagnostics", "features", "history", "resources", "section"]);
    expect(JSON.parse(JSON.stringify(props))).toEqual(props);
    expect(props).toMatchObject({ section: "switches", history: [], features: { googleLogin: { revision: 0 } } });
  });

  test.each(["UNAUTHORIZED", "FORBIDDEN"])("does not compose configuration after %s", async (code) => {
    const refusal = { code };
    mocks.read.mockRejectedValue(refusal);
    await expect(loadScreen(adminScreenInput())).rejects.toBe(refusal);
    expect(mocks.workspace).not.toHaveBeenCalled();
  });

  test.each(["integrations", "infrastructure", "setup"])("opens %s without requesting override stores", async (section) => {
    mocks.read.mockResolvedValue({ diagnostics: resolveConfigDiagnostics({ environment: {} }), resources: [], features: null, history: [] });
    await renderAdmin({ children: await loadScreen(adminScreenInput({ searchParams: { section } })) });
    expect(mocks.read).toHaveBeenCalledWith({ includeOverrides: false }, { signal: expect.any(AbortSignal) });
    expect(mocks.workspace.mock.calls[0][0]).toMatchObject({ section, features: null, history: [] });
  });

  test("an unknown section falls back to switches", async () => {
    await renderAdmin({ children: await loadScreen(adminScreenInput({ searchParams: { section: "invalid" } })) });
    expect(mocks.workspace.mock.calls[0][0].section).toBe("switches");
    expect(mocks.read).toHaveBeenCalledWith({ includeOverrides: true }, { signal: expect.any(AbortSignal) });
  });

  test("native optional-store unavailability remains a safe unavailable view", async () => {
    mocks.read.mockResolvedValue({ diagnostics: resolveConfigDiagnostics({ environment: {} }), resources: [], features: null, history: [] });
    await renderAdmin({ children: await loadScreen(adminScreenInput()) });
    expect(mocks.workspace.mock.calls[0][0]).toMatchObject({ features: null, history: [] });
  });

  test("the legacy debug redirect retains the URL locale without a framework scope", async () => {
    const input = adminScreenInput({ locale: "es" });
    let response: unknown;
    try {
      await loadDebug(input);
    } catch (error) {
      response = error;
    }
    assert(response instanceof Response);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/admin/config");
    const router = createMemoryRouter([
      {
        path: "/admin/debug",
        loader: () => {
          throw response;
        },
      },
      { path: "/admin/config", loader: () => null },
    ], {
      basename: localizedPathname({ pathname: "/", locale: input.locale }),
      initialEntries: [localizedPathname({ pathname: "/admin/debug", locale: input.locale })],
    });
    try {
      await expect.poll(() => router.state.initialized && router.state.navigation.state === "idle").toBe(true);
      expect(router.state.errors).toBeNull();
      expect(router.state.location.pathname).toBe(localizedPathname({ pathname: "/admin/config", locale: input.locale }));
      expect(router.state.location.search).toBe("");
      expect(mocks.read).not.toHaveBeenCalled();
      expect(mocks.workspace).not.toHaveBeenCalled();
    } finally {
      router.dispose();
    }
  });
});
