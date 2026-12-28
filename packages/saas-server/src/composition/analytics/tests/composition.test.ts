/** @aiPurpose Verify real application reader wiring and isolation from native auth request headers. */
import { beforeEach, expect, it, vi } from "vitest";

const boundary = vi.hoisted(() => ({ cookies: vi.fn(), session: vi.fn(), resolve: vi.fn(), db: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/request-transport.ts", () => ({ readRequestTransportHeaders: boundary.cookies }));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ getCurrentSession: boundary.session }));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: boundary.db }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/index.ts", () => ({ toPurchase: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/analytics/server/index.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/saas-server/modules/analytics/server/index.ts")>(),
  createAnalyticsService: () => ({ contexts: { getId: boundary.resolve } }),
}));

import { createApplicationAnalytics } from "../index";
import { createApplicationAnalyticsService } from "../service";
import { createApplicationCommerceAnalytics } from "../commerce";
import { createCommerceAnalyticsComposition } from "../commerce-service";
import { createCatalogRegistry, getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { InstalledApplicationBilling } from "../../billing/contracts";
import { ANALYTICS_CONTEXT_COOKIE } from "@xsaas/saas-server/modules/analytics/server/index.ts";

beforeEach(() => {
  vi.resetAllMocks();
  boundary.cookies.mockResolvedValue(new Headers({ cookie: `${ANALYTICS_CONTEXT_COOKIE}=browser-capability` }));
  boundary.session.mockResolvedValue({ kind: "cookie", userId: "session-user", user: { id: "untrusted-nested-user" } });
  boundary.resolve.mockResolvedValue("resolved-context");
});

it("constructs native fact producers without acquiring D1, cookies or session identity", () => {
  const first = createApplicationAnalyticsService();
  const second = createApplicationAnalyticsService();
  expect(first).not.toBe(second);
  expect(first.accountWorkspace).not.toBe(second.accountWorkspace);
  expect(boundary.db).not.toHaveBeenCalled();
  expect(boundary.cookies).not.toHaveBeenCalled();
  expect(boundary.session).not.toHaveBeenCalled();
});

it("passes explicitly anonymous or proven account identity without a second session inference", async () => {
  const { readAccountWorkspaceAttribution } = createApplicationAnalytics().request;
  await expect(readAccountWorkspaceAttribution({ userId: null })).resolves.toEqual({ sourceSurface: "web", contextId: "resolved-context" });
  expect(boundary.resolve).toHaveBeenLastCalledWith({ contextToken: "browser-capability", userId: null });
  await expect(readAccountWorkspaceAttribution({ userId: "proven-user" })).resolves.toEqual({ sourceSurface: "web", contextId: "resolved-context" });
  expect(boundary.resolve).toHaveBeenLastCalledWith({ contextToken: "browser-capability", userId: "proven-user" });
  expect(boundary.session).not.toHaveBeenCalled();
});

it("uses the canonical native userId at the cookie-only Action boundary", async () => {
  await expect(createApplicationAnalytics().request.readActionAttribution()).resolves.toEqual({ sourceSurface: "web", contextId: "resolved-context" });
  expect(boundary.session).toHaveBeenCalledOnce();
  expect(boundary.resolve).toHaveBeenCalledWith({ contextToken: "browser-capability", userId: "session-user" });
});

it("returns absent attribution without blocking authentication outside a browser request", async () => {
  boundary.cookies.mockRejectedValue(new Error("outside App Router request"));
  await expect(createApplicationAnalytics().request.readAccountWorkspaceAttribution({ userId: null })).resolves.toEqual({ sourceSurface: "web", contextId: null });
  expect(boundary.resolve).not.toHaveBeenCalled();
});

it("reads native auth headers without consulting framework cookies or session", async () => {
  const analytics = createApplicationAnalytics();
  const headers = new Headers({ cookie: "other=ignored; analytics_context=native-context-token; session=private-session" });
  await expect(analytics.request.readAccountWorkspaceAttribution({ headers, userId: "native-user" })).resolves.toEqual({ sourceSurface: "web", contextId: "resolved-context" });
  expect(boundary.resolve).toHaveBeenCalledWith({ contextToken: "native-context-token", userId: "native-user" });
  expect(boundary.cookies).not.toHaveBeenCalled();
  expect(boundary.session).not.toHaveBeenCalled();
});

it("does not fall back to an unrelated framework cookie when native headers have none", async () => {
  await expect(createApplicationAnalytics().request.readContext({ headers: new Headers(), userId: null })).resolves.toBeNull();
  expect(boundary.cookies).not.toHaveBeenCalled();
  expect(boundary.session).not.toHaveBeenCalled();
  expect(boundary.resolve).not.toHaveBeenCalled();
});

it("rejects bearer session attribution before reading framework cookies", async () => {
  boundary.session.mockResolvedValue({ kind: "bearer", userId: "machine-user" });
  await expect(createApplicationAnalytics().request.readActionAttribution()).resolves.toEqual({ sourceSurface: "web", contextId: null });
  expect(boundary.cookies).not.toHaveBeenCalled();
  expect(boundary.resolve).not.toHaveBeenCalled();
});

it("isolates Action session resolution failures", async () => {
  boundary.session.mockRejectedValue(new Error("outside authentication request"));
  await expect(createApplicationAnalytics().request.readActionAttribution()).resolves.toEqual({ sourceSurface: "web", contextId: null });
  expect(boundary.cookies).not.toHaveBeenCalled();
  expect(boundary.resolve).not.toHaveBeenCalled();
});

it("reads the published pricing policy and catalog without acquiring D1", () => {
  boundary.db.mockImplementation(() => {
    throw new Error("unexpected pricing database acquisition");
  });
  const { commerce } = createApplicationCommerceAnalytics();
  const products = getCatalogRegistry().document.products;
  expect(commerce.policy.items).toHaveLength(products.length);
  for (const product of products) {
    const selection = commerce.getCatalogItem({ productId: product.id, revision: product.revision });
    const currency = product.price.currency.toUpperCase();
    if (Object.hasOwn(commerce.policy.currencyMinorUnits, currency)) {
      expect(selection).toEqual({ item: { item_id: `${product.id}-r${product.revision}`, item_name: product.name, item_category: product.kind }, currency });
    } else {
      expect(selection).toBeNull();
    }
  }
  expect(boundary.db).not.toHaveBeenCalled();
});

it("uses the supplied commercial catalog without inferring identity or acquiring its provider", () => {
  const document = getCatalogRegistry().document;
  const catalog = createCatalogRegistry({
    ...document, products: document.products.map((product) => ({ ...product, name: `Selected ${product.name}` })),
  });
  const getProvider = vi.fn<InstalledApplicationBilling["getProvider"]>();
  const { commerce } = createCommerceAnalyticsComposition({ billing: {
    getCatalogRegistry: () => catalog, getProvider,
    getProviderConfiguration: () => ({ mode: "test", scopeValid: true }),
  } });
  expect(commerce.policy.items.map((item) => item.item_name)).toEqual(catalog.document.products.map((product) => product.name));
  expect(getProvider).not.toHaveBeenCalled();
  expect(boundary.db).not.toHaveBeenCalled();
  expect(boundary.cookies).not.toHaveBeenCalled();
  expect(boundary.session).not.toHaveBeenCalled();
});
