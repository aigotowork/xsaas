import { beforeEach, describe, expect, test, vi } from "vitest";
import type { createTranslator } from "use-intl/core";

import { DEFAULT_LOCALE, ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";

interface RuntimeGetTranslations {
  (namespaceOrOptions?: string | { locale?: Locale; namespace?: string }): Promise<
    ReturnType<typeof createTranslator<Record<string, string>>>
  >;
}

// What the mocked `getUserLocale` answers, reset per test.
let userLocale: Locale;

vi.mock("server-only", () => ({}));

vi.mock("./locale.ts", () => ({ getUserLocale: vi.fn(async () => userLocale) }));

const { getLocale, getTranslations } = await import("./server");
// These cases select plain keys from runtime catalogs; generated ICU contracts have separate fixtures.
const getRuntimeTranslations: RuntimeGetTranslations = getTranslations;

const OTHER_LOCALE = ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE);

function readPath(catalog: Record<string, unknown>, path: readonly string[]): unknown {
  return path.reduce<unknown>(
    (node, key) => (node as Record<string, unknown> | undefined)?.[key],
    catalog,
  );
}

// The first plain string leaf — no ICU placeholder, no rich-text tag — that the two catalogs
// translate differently. Derived from the catalogs so a fork that rewrites its copy stays green.
function findDivergentLeaf(
  node: unknown,
  other: Record<string, unknown>,
  path: string[] = [],
): string[] | null {
  if (typeof node === "string") {
    const isPlain = !node.includes("{") && !node.includes("<");

    return isPlain && path.length > 1 && readPath(other, path) !== node ? path : null;
  }

  if (!node || typeof node !== "object" || Array.isArray(node)) {
    return null;
  }

  for (const [key, value] of Object.entries(node)) {
    const found = findDivergentLeaf(value, other, [...path, key]);
    if (found) {
      return found;
    }
  }

  return null;
}

const defaultCatalog = await loadCatalog(DEFAULT_LOCALE);
const otherCatalog = OTHER_LOCALE ? await loadCatalog(OTHER_LOCALE) : {};
const leafPath = findDivergentLeaf(defaultCatalog, otherCatalog) ?? [];
const namespace = leafPath.slice(0, -1).join(".");
const key = leafPath.at(-1) ?? "";

beforeEach(() => {
  userLocale = DEFAULT_LOCALE;
});

// The precedence itself is pinned in `locale.test.ts`; this only proves there is no second rule here.
describe("getLocale", () => {
  test.each(ENABLED_LOCALES)("answers what getUserLocale answers (%s)", async (locale) => {
    userLocale = locale;

    await expect(getLocale()).resolves.toBe(locale);
  });
});

describe.runIf(OTHER_LOCALE && leafPath.length > 1)("getTranslations", () => {
  test("binds a namespace to the locale of the request", async () => {
    userLocale = OTHER_LOCALE!;
    const t = await getRuntimeTranslations(namespace);

    expect(t(key)).toBe(readPath(otherCatalog, leafPath));
  });

  test("serves the whole catalog when no namespace is given", async () => {
    userLocale = OTHER_LOCALE!;
    const t = await getRuntimeTranslations();

    expect(t(leafPath.join("."))).toBe(readPath(otherCatalog, leafPath));
  });

  test("an explicit locale overrides the request", async () => {
    userLocale = OTHER_LOCALE!;
    const t = await getRuntimeTranslations({ locale: DEFAULT_LOCALE, namespace });

    expect(t(key)).toBe(readPath(defaultCatalog, leafPath));
  });
});
