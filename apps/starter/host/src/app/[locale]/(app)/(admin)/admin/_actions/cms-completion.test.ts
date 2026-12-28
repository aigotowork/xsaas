/** @aiPurpose Pin framework-only CMS refresh behavior independently of native mutation/cache effects. */
import { beforeEach, expect, test, vi } from "vitest";

const { revalidatePath, purgeMarkdownPageCache } = vi.hoisted(() => ({
  revalidatePath: vi.fn(), purgeMarkdownPageCache: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@xsaas/saas-server/modules/content/representations/purge-page-cache.ts", () => ({ purgeMarkdownPageCache }));

import { completeCmsAction } from "@xsaas/saas-vinext/actions/completion/browser.ts";

beforeEach(() => vi.resetAllMocks());

test.each(["deleteCmsEntry", "deleteCmsTag", "revertCmsEntryVersion"])("%s completion covers previous public addresses and Admin descendants", (operationId) => {
  completeCmsAction({ operationId });

  // Old slugs can disappear from the native result; the locale tree covers them after a commit.
  expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/[locale]", "layout");
});

test.each(["getCmsEntryVersions", "listCmsEntries", "searchCmsIcons", "parseCmsCustomIcon", "generateSeoDescription"])("%s completion performs no write refresh", (operationId) => {
  completeCmsAction({ operationId });

  expect(revalidatePath).not.toHaveBeenCalled();
});

test("framework completion preserves the domain's already warmed Markdown cache", () => {
  completeCmsAction({ operationId: "updateCmsEntry" });

  expect(purgeMarkdownPageCache).not.toHaveBeenCalled();
});
