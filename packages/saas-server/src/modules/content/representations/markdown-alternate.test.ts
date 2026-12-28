import { beforeEach, expect, test, vi } from "vitest";

import { STATIC_PUBLIC_ROUTES } from "@xsaas/app/config/constants/public-site/public-routes.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import type { FileContentRouteCapabilities } from "@xsaas/saas-server/modules/content/index.ts";

const capabilities = vi.hoisted((): FileContentRouteCapabilities => ({ release: "fixture", partitions: [], pages: [] }));
vi.mock("virtual:content-route-capabilities", () => ({ default: capabilities }));

import { readMarkdownAlternate } from "./markdown-alternate";

beforeEach(() => {
  capabilities.partitions = [
    { collection: "blog", enabled: true, source: { id: "files", kind: "mdx", slugPrefix: "file-" } },
    { collection: "blog", enabled: true, source: { id: "cms", kind: "cms", slugPrefix: "cms-" } },
    { collection: "docs", enabled: false, source: { id: "disabled-cms", kind: "cms", mount: "/docs/disabled" } },
  ];
  capabilities.pages = [{ locale: DEFAULT_LOCALE, pathname: "/blog/file-complete", markdown: "complete" }];
});

test("retains registered code representations without reading content repositories", async () => {
  expect(await readMarkdownAlternate({ pathname: STATIC_PUBLIC_ROUTES[0].pathname })).not.toBeNull();
});

test("advertises only the actual language of a complete MDX representation", async () => {
  for (const locale of ENABLED_LOCALES) {
    const pathname = localizedPathname({ pathname: "/blog/file-complete", locale });
    const alternate = await readMarkdownAlternate({ pathname });
    if (locale === DEFAULT_LOCALE) {
      expect(alternate?.path).toBe(`${pathname}.md`);
    } else {
      expect(alternate).toBeNull();
    }
  }
});

test.each(["unsupported", "disabled"] as const)("omits MDX discovery when conversion is %s", async (markdown) => {
  capabilities.pages = [{ locale: DEFAULT_LOCALE, pathname: "/blog/file-dynamic", markdown }];
  expect(await readMarkdownAlternate({ pathname: "/blog/file-dynamic" })).toBeNull();
  expect(await readMarkdownAlternate({ pathname: "/blog/file-missing" })).toBeNull();
});

test("delegates enabled CMS content and rejects a disabled CMS partition", async () => {
  expect(await readMarkdownAlternate({ pathname: "/blog/cms-entry" })).not.toBeNull();
  expect(await readMarkdownAlternate({ pathname: "/docs/disabled/entry" })).toBeNull();
});
