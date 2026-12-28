/** @aiPurpose Ensure production mounts require live admission and serialize only public entry context. */
import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

vi.mock("server-only", () => ({}));
const admission = vi.hoisted(() => ({ session: vi.fn(), admin: vi.fn(), signIn: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ getCurrentSession: admission.session }));
vi.mock("@xsaas/saas-vinext/utils/auth-redirect.ts", () => ({
  requireAdminOrRedirectHome: admission.admin,
  redirectToSignIn: admission.signIn,
}));
vi.mock("./product-app.tsx", () => ({ ProductApp: () => null }));
vi.mock("./admin-app.tsx", () => ({ AdminApp: () => null }));

import { ProductWorkspacePage } from "./product-workspace-page.tsx";
import { AdminWorkspacePage } from "./admin-workspace-page.tsx";

beforeEach(() => vi.resetAllMocks());

test("anonymous product access follows the sign-in guard before mounting", async () => {
  const redirect = new Error("sign-in redirect");
  admission.session.mockResolvedValue(null);
  admission.signIn.mockRejectedValue(redirect);
  await expect(ProductWorkspacePage({ params: Promise.resolve({ locale: DEFAULT_LOCALE }) })).rejects.toBe(redirect);
  expect(admission.signIn).toHaveBeenCalledOnce();
});

test("an admitted product session is not serialized as SPA business state", async () => {
  admission.session.mockResolvedValue({ user: { id: "private-session-canary" }, teams: ["private-team-canary"] });
  const page = await ProductWorkspacePage({ params: Promise.resolve({ locale: DEFAULT_LOCALE }) });
  expect(page.props).toEqual({ locale: DEFAULT_LOCALE });
  expect(admission.signIn).not.toHaveBeenCalled();
});

test("admin refusal stops the management mount", async () => {
  const redirect = new Error("live-admin redirect");
  admission.admin.mockRejectedValue(redirect);
  await expect(AdminWorkspacePage({ params: Promise.resolve({ locale: DEFAULT_LOCALE }) })).rejects.toBe(redirect);
  expect(admission.admin).toHaveBeenCalledOnce();
});

test("admitted admin mounts expose only locale and independently reacquire admission", async () => {
  admission.admin.mockResolvedValue({ user: { id: "private-admin-canary", role: "admin" } });
  const page = await AdminWorkspacePage({ params: Promise.resolve({ locale: DEFAULT_LOCALE }) });
  expect(page.props).toEqual({ locale: DEFAULT_LOCALE });
  admission.admin.mockRejectedValueOnce(new Error("role revoked"));
  await expect(AdminWorkspacePage({ params: Promise.resolve({ locale: DEFAULT_LOCALE }) })).rejects.toThrow("role revoked");
});
