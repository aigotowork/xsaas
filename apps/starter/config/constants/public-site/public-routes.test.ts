import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { STATIC_PUBLIC_ROUTES } from "./public-routes";

const LOCALE_ROOT_DIR = fileURLToPath(new URL("../../../host/src/app/[locale]", import.meta.url));
const PAGE_FILE_PATTERN = /^page\.(?:tsx?|jsx?)$/;

// The walk starts at the locale root and excludes by name, so a new route group is covered by
// default instead of opting in. `(app)` is session-gated and `(auth)` is a credential flow, so no
// public surface may list either; `blog` and `docs` are route families declared in their own lists.
const EXCLUDED_DIRECTORIES: ReadonlySet<string> = new Set(["(app)", "(auth)", "blog", "docs"]);

function isRouteGroup(segment: string): boolean {
  return segment.startsWith("(") && segment.endsWith(")");
}

function isDynamicSegment(segment: string): boolean {
  return segment.startsWith("[") && segment.endsWith("]");
}

function collectStaticPagePathnames({
  dir,
  segments = [],
  skip = new Set<string>(),
}: {
  dir: string;
  segments?: string[];
  // Matched against a directory name at any depth, because an excluded route family such as `blog`
  // sits below the route group that holds it.
  skip?: ReadonlySet<string>;
}): string[] {
  const pathnames: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && PAGE_FILE_PATTERN.test(entry.name)) {
      pathnames.push(segments.length === 0 ? "/" : `/${segments.join("/")}`);
      continue;
    }

    if (!entry.isDirectory() || isDynamicSegment(entry.name) || skip.has(entry.name)) {
      continue;
    }

    pathnames.push(
      ...collectStaticPagePathnames({
        dir: `${dir}/${entry.name}`,
        segments: isRouteGroup(entry.name) ? segments : [...segments, entry.name],
        skip,
      })
    );
  }

  return pathnames;
}

function expectStaticPageDeclarations({
  dir,
  declaredPathnames,
}: {
  dir: string;
  declaredPathnames: readonly string[];
}): void {
  const staticPagePathnames = collectStaticPagePathnames({ dir, skip: EXCLUDED_DIRECTORIES });

  expect(
    staticPagePathnames.length,
    "Static public page discovery must not be empty",
  ).toBeGreaterThan(0);
  expect(
    staticPagePathnames.filter((pathname) => !declaredPathnames.includes(pathname)),
    "Static public pages missing from STATIC_PUBLIC_ROUTES",
  ).toEqual([]);
  expect(
    declaredPathnames.filter((pathname) => !staticPagePathnames.includes(pathname)),
    "STATIC_PUBLIC_ROUTES entries without a static public page",
  ).toEqual([]);
}

describe("STATIC_PUBLIC_ROUTES", () => {
  test("declares exactly the discovered static public pages", () => {
    expectStaticPageDeclarations({
      dir: LOCALE_ROOT_DIR,
      declaredPathnames: STATIC_PUBLIC_ROUTES.map(({ pathname }) => pathname),
    });
  });
});

describe("static public page discovery", () => {
  let fixtureDir: string;

  beforeEach(() => {
    fixtureDir = mkdtempSync(join(tmpdir(), "xsaas-public-routes-"));
  });

  afterEach(() => {
    rmSync(fixtureDir, { recursive: true, force: true });
  });

  test.each(["tsx", "ts", "jsx", "js"])(
    "rejects an undeclared page.%s added under a new route group",
    (extension) => {
      writeFixtureFile({ root: fixtureDir, relativePath: "page.tsx" });
      expectStaticPageDeclarations({ dir: fixtureDir, declaredPathnames: ["/"] });

      writeFixtureFile({
        root: fixtureDir,
        relativePath: `(new-public)/new-page/page.${extension}`,
      });

      expect(() =>
        expectStaticPageDeclarations({ dir: fixtureDir, declaredPathnames: ["/"] }),
      ).toThrow(/Static public pages missing from STATIC_PUBLIC_ROUTES/);

      expectStaticPageDeclarations({ dir: fixtureDir, declaredPathnames: ["/", "/new-page"] });
    },
  );

  test("rejects a stale declaration after its page is deleted", () => {
    writeFixtureFile({ root: fixtureDir, relativePath: "page.tsx" });
    writeFixtureFile({ root: fixtureDir, relativePath: "old/page.tsx" });
    const declaredPathnames = ["/", "/old"];
    expectStaticPageDeclarations({ dir: fixtureDir, declaredPathnames });

    rmSync(join(fixtureDir, "old/page.tsx"));

    expect(() =>
      expectStaticPageDeclarations({ dir: fixtureDir, declaredPathnames }),
    ).toThrow(/STATIC_PUBLIC_ROUTES entries without a static public page/);

    expectStaticPageDeclarations({ dir: fixtureDir, declaredPathnames: ["/"] });
  });

  test("keeps route groups transparent and excludes dynamic pages and separately owned families", () => {
    const relativePaths = [
      "page.ts",
      "(marketing)/(nested)/about/page.js",
      "(app)/dashboard/page.tsx",
      "(auth)/sign-in/page.jsx",
      "(marketing)/blog/page.tsx",
      "(marketing)/docs/page.js",
      "(marketing)/[slug]/page.ts",
      "(marketing)/[...path]/page.tsx",
      "(marketing)/[[...path]]/page.jsx",
      "(marketing)/layout.tsx",
      "not-a-page/page.mdx",
      "not-a-page/page.test.tsx",
      "not-a-page/page.tsx.bak",
      "not-a-page/route.ts",
    ];

    for (const relativePath of relativePaths) {
      writeFixtureFile({ root: fixtureDir, relativePath });
    }

    expectStaticPageDeclarations({ dir: fixtureDir, declaredPathnames: ["/", "/about"] });
  });

  test("rejects an empty discovery tree instead of passing vacuously", () => {
    expect(() =>
      expectStaticPageDeclarations({ dir: fixtureDir, declaredPathnames: [] }),
    ).toThrow(/Static public page discovery must not be empty/);
  });
});

function writeFixtureFile({ root, relativePath }: { root: string; relativePath: string }): void {
  const filePath = join(root, relativePath);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, "export default function Page() { return null; }\n");
}
