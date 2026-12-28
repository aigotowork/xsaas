import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { compiledContent, cmsGateway } from "../tests/fixtures";
import type { ContentConfig } from "../contracts";
import { type ContentBuild, buildFileContent } from "@xsaas/tooling/build/content/build.ts";
import { createDocsReader } from "./service";
import { createDocsSearch } from "./search";

const fixture = vi.hoisted(() => {
  const config: ContentConfig = { collections: {
    blog: { enabled: false, indexing: "allow", sitemap: "include", sources: [] },
    docs: { enabled: true, indexing: "allow", sitemap: "include", sources: [{ id: "guides", kind: "mdx", root: "content/docs", mount: "/docs/guides" }] },
  } };
  return { config, build: null as ContentBuild | null };
});

vi.mock("server-only", () => ({}));
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(), cache: (fn: unknown) => fn,
}));
vi.mock("virtual:content-bodies", () => ({ default: {} }));
vi.mock("virtual:content-text", () => ({ default: {
  [DEFAULT_LOCALE]: async () => ({ default: fixture.build!.text[DEFAULT_LOCALE] }),
} }));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => { throw new Error("The file provider must not load D1"); });

let rootDir: string;
beforeAll(async () => {
  rootDir = await mkdtemp(path.join(os.tmpdir(), "docs-provider-"));
  const directory = path.join(rootDir, "content/docs", DEFAULT_LOCALE);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, "guide.mdx"), "---\nid: guide\ntitle: Gateway guide\ndescription: Configure a gateway.\nstatus: published\n---\n## Gateway\n\nConnect the zephyr gateway.\n");
  await writeFile(path.join(directory, "private.mdx"), "---\nid: private\ntitle: Private\ndescription: Private draft.\nstatus: draft\n---\nPrivate zephyr sentinel.\n");
  fixture.build = await buildFileContent({ config: fixture.config, rootDir, release: "docs-provider-test" });
});
afterAll(async () => {
  if (rootDir) {
    await rm(rootDir, { recursive: true, force: true });
  }
});

function readers() {
  const files = { manifest: fixture.build!.manifest, readDiagnostics: async () => fixture.build!.diagnostics,
    readText: async ({ token, locale }: { token: string; locale: import("@xsaas/app/config/i18n/config.ts").Locale }) => fixture.build!.text[locale]?.[token] ?? null };
  const { content } = compiledContent({ config: fixture.config, files });
  const readBasis = vi.spyOn(content, "readCollectionBasis");
  const cms = cmsGateway();
  const search = createDocsSearch({ content, cms, files, config: fixture.config, cmsEnabled: false,
    searchRoutes: async () => [] });
  return { docs: createDocsReader({ content, cms, config: fixture.config, cmsEnabled: false, search }), readBasis };
}

test("connects compiled MDX artifacts through the real content provider, Docs route, navigation and search", async () => {
  const { docs, readBasis } = readers();
  const resolveDocsRoute = docs.resolveRoute;
  const readDocsNavigation = (locale: import("@xsaas/app/config/i18n/config.ts").Locale) => docs.readNavigation({ locale });
  const searchDocs = docs.search;
  const navigation = await readDocsNavigation(DEFAULT_LOCALE);
  expect(navigation.state).toBe("ready");
  expect(navigation.nodes.map((node) => node.resolvedPath)).toEqual(["/docs/guides/guide"]);
  const result = await resolveDocsRoute({ pathname: "/docs/guides/guide", locale: DEFAULT_LOCALE });
  expect(readBasis).toHaveBeenCalledTimes(2);
  expect(result.kind).toBe("page");
  if (result.kind === "page") {
    expect(result.value.headings).toMatchObject([{ id: "gateway", text: "Gateway" }]);
    expect(result.value.markdown).toContain("Connect the zephyr gateway.");
    expect(result.value.body?.format).toBe("mdx");
  }
  const results = await searchDocs({ query: "zephyr", locale: DEFAULT_LOCALE });
  expect(results.map((item) => item.resolvedPath)).toEqual(["/docs/guides/guide"]);
  expect(JSON.stringify(results)).not.toContain("Private zephyr sentinel");
});

test.skipIf(ENABLED_LOCALES.length < 2)("reuses one actual inventory for a missing translation without React request caching", async () => {
  const locale = ENABLED_LOCALES.find((item) => item !== DEFAULT_LOCALE)!;
  const { docs, readBasis } = readers();
  const resolveDocsRoute = docs.resolveRoute;
  const result = await resolveDocsRoute({ pathname: "/docs/guides/guide", locale });
  expect(result).toMatchObject({ kind: "page", value: { facts: { route: {
    rendition: "fallback", contentLocale: DEFAULT_LOCALE,
    fallbackTarget: { pathname: "/docs/guides/guide", locale: DEFAULT_LOCALE },
  } } } });
  expect(readBasis).toHaveBeenCalledOnce();
});
