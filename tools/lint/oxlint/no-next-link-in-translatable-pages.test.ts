import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

interface NavigationCase {
  name: string;
  file: string;
  source: string;
  errors: number;
}

interface NavigationDiagnostic {
  filename: string;
  severity: string;
  code: string;
  message: string;
}

const DIRECT_LINK = 'import Link from "next/link"; const ui = <Link href="/dashboard">Dashboard</Link>;';
const LOCALIZED_LINK = 'import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts"; const ui = <Link href="/dashboard">Dashboard</Link>;';
const CASES: NavigationCase[] = [
  { name: "public-direct", file: "src/app/[locale]/(marketing)/page.tsx", source: DIRECT_LINK, errors: 1 },
  { name: "admin-direct", file: "src/app/[locale]/(app)/(admin)/admin/page.tsx", source: DIRECT_LINK, errors: 1 },
  { name: "admin-nested-direct", file: "src/app/[locale]/(app)/(admin)/admin/mail/page.tsx", source: DIRECT_LINK, errors: 1 },
  { name: "admin-shared-component", file: "src/app/[locale]/(app)/(admin)/admin/_components/menu.tsx", source: DIRECT_LINK, errors: 1 },
  { name: "dashboard-direct", file: "src/app/[locale]/(app)/(dashboard)/dashboard/page.tsx", source: DIRECT_LINK, errors: 1 },
  { name: "named-direct", file: "src/app/[locale]/(app)/(admin)/admin/page.tsx", source: 'import { default as Link } from "next/link"; const ui = <Link href="/admin" />;', errors: 1 },
  { name: "namespace-direct", file: "src/app/[locale]/(app)/(admin)/admin/page.tsx", source: 'import * as Links from "next/link"; const ui = <Links.default href="/admin" />;', errors: 1 },
  { name: "public-localized", file: "src/app/[locale]/(marketing)/page.tsx", source: LOCALIZED_LINK, errors: 0 },
  { name: "admin-localized", file: "src/app/[locale]/(app)/(admin)/admin/page.tsx", source: LOCALIZED_LINK, errors: 0 },
  { name: "admin-alias-localized", file: "src/app/[locale]/(app)/(admin)/admin/page.tsx", source: 'import { Link as LocalLink } from "@xsaas/saas-vinext/i18n/navigation.ts"; const ui = <LocalLink href="/admin" />;', errors: 0 },
  { name: "admin-refresh-router", file: "src/app/[locale]/(app)/(admin)/admin/page.tsx", source: 'import { useRouter } from "next/navigation"; function refresh() { useRouter().refresh(); }', errors: 0 },
  { name: "outside-locale-admin", file: "src/app/admin/page.tsx", source: DIRECT_LINK, errors: 0 },
  { name: "outside-route-components", file: "src/components/shared-navigation.tsx", source: DIRECT_LINK, errors: 0 },
  { name: "machine-route", file: "src/app/api/page.tsx", source: DIRECT_LINK, errors: 0 },
  { name: "lookalike-locale", file: "src/app/[locale-other]/admin/page.tsx", source: DIRECT_LINK, errors: 0 },
];

describe("locale Link imports including admin through the real Oxlint CLI", () => {
  let directory: string;
  let diagnostics: NavigationDiagnostic[];
  let exitCode: number | null;

  beforeAll(() => {
    directory = mkdtempSync(join(tmpdir(), "i18n-navigation-"));
    for (const item of CASES) {
      const filename = join(directory, item.name, item.file);
      mkdirSync(dirname(filename), { recursive: true });
      writeFileSync(filename, item.source);
    }
    const plugin = join(directory, "plugin.mjs");
    writeFileSync(plugin,
      'import { noNextLinkInTranslatablePagesRule } from ' + JSON.stringify(resolve("tools/lint/oxlint/no-next-link-in-translatable-pages.js")) +
      '; export default { meta: { name: "project" }, rules: { "no-next-link-in-translatable-pages": noNextLinkInTranslatablePagesRule } };');
    const config = join(directory, "config.json");
    writeFileSync(config, JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [{ name: "project", specifier: plugin }],
      rules: { "project/no-next-link-in-translatable-pages": "error" },
    }));
    const run = spawnSync(resolve("node_modules/.bin/oxlint"), ["--config", config, "--no-ignore", "--threads", "1", "--format", "json", directory], { encoding: "utf8", timeout: 30_000 });
    if (run.error) {
      throw run.error;
    }
    exitCode = run.status;
    diagnostics = JSON.parse(run.stdout).diagnostics;
    if (exitCode !== 1) {
      throw new Error(run.stderr + run.stdout);
    }
  });

  afterAll(() => {
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("keeps the existing blocking severity", () => {
    expect(exitCode).toBe(1);
    expect(diagnostics.length).toBeGreaterThan(0);
    expect(diagnostics.every((item) => item.severity === "error")).toBe(true);
  });

  it.each(CASES)("$name", ({ name, file, errors }) => {
    const filename = join(directory, name, file);
    const reported = diagnostics.filter((item) => resolve(item.filename) === filename);
    expect(reported).toHaveLength(errors);
    expect(reported.every((item) => item.code.includes("no-next-link-in-translatable-pages"))).toBe(true);
  });

  it("explains the supported admin behavior without the obsolete exemption", () => {
    const diagnostic = diagnostics.find((item) => resolve(item.filename) === join(directory, "admin-direct", CASES[1].file))!;
    expect(diagnostic.message).toContain("including admin");
    expect(diagnostic.message).toContain("@xsaas/saas-vinext/i18n/navigation.ts");
    expect(diagnostic.message).not.toContain("exempt");
  });
});
