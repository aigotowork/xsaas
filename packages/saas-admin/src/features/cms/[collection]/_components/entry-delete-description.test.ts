import { describe, expect, test } from "vitest";

import { getTranslator } from "@xsaas/i18n/translator.ts";

describe("describeEntryDelete", () => {
  test("names no translation when none goes with the entry", async () => {
    const t = await getTranslator({ locale: "en", namespace: "Client.Admin.Cms" });

    expect(t("deleteEntryDescription", { count: 0 })).toBe("This will permanently delete this entry.");
  });

  // "all 1 of its translation" read wrong; one sibling takes the singular, with no count.
  test("uses the singular for one translation", async () => {
    const t = await getTranslator({ locale: "en", namespace: "Client.Admin.Cms" });
    const description = t("deleteEntryDescription", { count: 1 });

    expect(description).toBe("This will permanently delete this entry and its translation.");
    expect(description).not.toContain("all 1");
  });

  test("uses the plural with the count for more than one translation", async () => {
    const t = await getTranslator({ locale: "en", namespace: "Client.Admin.Cms" });

    expect(t("deleteEntryDescription", { count: 3 })).toBe(
      "This will permanently delete this entry and all 3 of its translations.",
    );
  });

  test("keeps the deletion scope explicit in Chinese", async () => {
    const t = await getTranslator({ locale: "zh", namespace: "Client.Admin.Cms" });

    expect(t("deleteEntryDescription", { count: 0 })).toBe("此条目将被永久删除。");
    expect(t("deleteEntryDescription", { count: 3 })).toBe("此条目及其全部 3 个翻译将被永久删除。");
  });
});
