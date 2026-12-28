import { describe, expect, test, vi } from "vitest";
import { createRetentionService } from "./retention";
import type { RetentionDependencies } from "./ports";
vi.mock("server-only", () => ({}));

function createFixture(overrides: Partial<RetentionDependencies> = {}) {
  const dependencies: RetentionDependencies = {
    repo: { findDeadApiKeys: vi.fn(async () => []), purgeExpiredTeamInvitations: vi.fn(async () => 0),
      findCmsVersionBacklog: vi.fn(async () => []), findReferencedObjectKeys: vi.fn(async () => []) },
    deleteDeadApiKeys: vi.fn(async () => 0), pruneCmsEntryVersions: vi.fn(async () => undefined),
    purgeObjectCaches: vi.fn(async () => undefined), cmsEnabled: false,
    ...overrides,
  };
  return { dependencies, service: createRetentionService(dependencies) };
}

describe("retention native dependencies", () => {
  test("disabled CMS preserves version history without reading its repo", async () => {
    const { dependencies, service } = createFixture();
    await expect(service.purgeExcessCmsEntryVersions()).resolves.toBe(0);
    expect(dependencies.repo.findCmsVersionBacklog).not.toHaveBeenCalled();
    expect(dependencies.pruneCmsEntryVersions).not.toHaveBeenCalled();
  });

  test("credential deletion receives exactly the selected IDs and original cutoff", async () => {
    const { dependencies, service } = createFixture();
    const now = new Date("2026-06-01T00:00:00Z");
    vi.mocked(dependencies.repo.findDeadApiKeys).mockResolvedValue(["key-1"]);
    vi.mocked(dependencies.deleteDeadApiKeys).mockResolvedValue(1);
    await expect(service.purgeExpiredApiKeys({ now })).resolves.toBe(1);
    expect(dependencies.repo.findDeadApiKeys).toHaveBeenCalledWith({ now });
    expect(dependencies.deleteDeadApiKeys).toHaveBeenCalledWith({ ids: ["key-1"], now });
  });

  test("backlog pruning uses the injected write-path history capability", async () => {
    const { dependencies, service } = createFixture({ cmsEnabled: true });
    vi.mocked(dependencies.repo.findCmsVersionBacklog).mockResolvedValue([{ entryId: "entry-1" }, { entryId: "entry-2" }]);
    await expect(service.purgeExcessCmsEntryVersions()).resolves.toBe(2);
    expect(dependencies.pruneCmsEntryVersions).toHaveBeenCalledWith("entry-1");
    expect(dependencies.pruneCmsEntryVersions).toHaveBeenCalledWith("entry-2");
  });
});
