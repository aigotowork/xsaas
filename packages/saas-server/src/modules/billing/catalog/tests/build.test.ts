import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { loadCatalogSources, validateBillingCatalog } from "@xsaas/tooling/billing-catalog/check.ts";

describe("billing catalog build check", () => {
  it("loads definition files and compares a retained original snapshot without git", async () => {
    const directory = await mkdtemp(join(tmpdir(), "billing-catalog-"));
    try {
      const baselineFile = join(directory, "baseline.json");
      await writeFile(baselineFile, JSON.stringify(await loadCatalogSources()));
      const result = await validateBillingCatalog({ baselineFile });
      expect(result.baseline).toBe("compared");
      expect(result.registry.document.products.length).toBeGreaterThan(0);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("fails clearly on an explicit invalid git baseline", async () => {
    await expect(validateBillingCatalog({ baselineRef: "--invalid" })).rejects.toThrow("catalog_invalid_baseline_ref");
    await expect(validateBillingCatalog({ baselineRef: "catalog-test-missing-ref" })).rejects.toThrow();
  });

  it("compares the committed baseline, including the retained original inline layout", async () => {
    const result = await validateBillingCatalog({ baselineRef: "HEAD" });
    expect(["compared", "initial_release"]).toContain(result.baseline);
  });
});
