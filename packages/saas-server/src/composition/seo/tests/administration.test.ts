/** @aiPurpose Verify source reads stay behind authorization and preserve native directory failure states. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { adminSeoQuerySchema } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import type { AdminDirectoryBasis, CandidateRef } from "@xsaas/saas-server/modules/seo/pages/index.ts";

const service = vi.hoisted(() => ({ requireAdmin: vi.fn(), basis: vi.fn(), inventory: vi.fn(), page: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ requireAdmin: service.requireAdmin }));
vi.mock("@xsaas/saas-server/composition/seo/index.ts", () => ({ createApplicationSeoPageService: () => ({ readAdminDirectoryBasis: service.basis, readAdminInventory: service.inventory, readAdminPage: service.page }) }));

import { readAdminSeoDirectory, readAdminSeoOverview, readAdminSeoPage } from "../administration";

const candidate: CandidateRef = { source: { kind: "mdx", sourceId: "files", recordId: "article" }, contentLocale: DEFAULT_LOCALE };

describe("authorized SEO query facade", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    service.requireAdmin.mockResolvedValue({ userId: "staff" });
    service.basis.mockResolvedValue(emptyBasis());
  });

  it("does not read any source when authorization fails", async () => {
    service.requireAdmin.mockRejectedValue(new Error("forbidden"));
    await expect(readAdminSeoOverview()).rejects.toThrow("forbidden");
    await expect(readAdminSeoDirectory({ query: adminSeoQuerySchema.parse({}) })).rejects.toThrow("forbidden");
    await expect(readAdminSeoPage({ candidate })).rejects.toThrow("forbidden");
    expect(service.basis).not.toHaveBeenCalled();
    expect(service.inventory).not.toHaveBeenCalled();
    expect(service.page).not.toHaveBeenCalled();
  });

  it("reads one native basis for a tree projection and keeps unknown counts", async () => {
    const basis = emptyBasis();
    basis.directory.completeness = "incomplete";
    basis.directory.sources = [{ sourceId: "files", state: "failed", failureCode: "unavailable" }];
    service.basis.mockResolvedValue(basis);
    const result = await readAdminSeoDirectory({ query: adminSeoQuerySchema.parse({ view: "tree" }) });
    expect(service.basis).toHaveBeenCalledTimes(1);
    expect(service.inventory).not.toHaveBeenCalled();
    expect(result.inventory).toBeNull();
    expect(result.tree?.totalGroups).toEqual({ state: "unknown", observed: 0, reason: "incomplete" });
    expect(result.tree?.basis.sources[0].state).toBe("failed");
  });

  it("retains source-disabled detail without reading around the source gate", async () => {
    const basis = emptyBasis();
    basis.directory.sources = [{ sourceId: "files", state: "disabled", disabledReason: "unselected" }];
    service.basis.mockResolvedValue(basis);
    const result = await readAdminSeoPage({ candidate });
    expect(result.row).toBeNull();
    expect(result.source?.state).toBe("disabled");
    expect(service.page).not.toHaveBeenCalled();
  });

  it("propagates an uncertain missing candidate instead of converting failure to not-found", async () => {
    const basis = emptyBasis();
    basis.directory.completeness = "incomplete";
    service.basis.mockResolvedValue(basis);
    await expect(readAdminSeoPage({ candidate })).rejects.toMatchObject({ cause: { code: "seo.source_unavailable", retryable: true } });
    expect(service.basis).toHaveBeenCalledTimes(1);
    expect(service.page).not.toHaveBeenCalled();
  });

  it("proves a missing candidate from one complete basis outside React render caching", async () => {
    await expect(readAdminSeoPage({ candidate })).resolves.toMatchObject({ row: null });
    expect(service.basis).toHaveBeenCalledTimes(1);
    expect(service.page).not.toHaveBeenCalled();
  });
});

function emptyBasis(): AdminDirectoryBasis {
  return {
    directory: { collectedAt: "2026-11-01T00:00:00.000Z", configurationRevision: "test", contentRelease: "test", audience: "admin", completeness: "complete", pages: [], sources: [], conflicts: [], diagnostics: [] },
    context: { canonicalSiteUrl: "https://example.invalid", evaluatedAt: "2026-11-01T00:00:00.000Z", environment: "preview", productionIndexingEnabled: false, enabledLocales: [DEFAULT_LOCALE], defaultLocale: DEFAULT_LOCALE, sources: [], conflictedKeys: [], collections: [], defaults: { siteName: "test", titleTemplate: "%s", title: "test" } },
    rows: [],
  };
}
