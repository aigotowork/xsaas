/** @aiPurpose Verify incremental directory governance, complete reporting and real CLI failure semantics. */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { affectedDirectories, inspectStructure, readStructureFiles, STRUCTURE_RULES } from "./structure.mjs";

const temporaryDirectories: string[] = [];
const CLI_PROCESS_TIMEOUT_MS = 20_000;
const CLI_TEST_TIMEOUT_MS = 60_000;
const cli = resolve("scripts/checks/governance/check-structure.mjs");
const orientation = "# Module\n\nOwns a focused capability.\n\n## Dependencies\nConsumers use its native exports.\n\n## Files\nSee the implementation in this directory.\n";

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("structure governance", () => {
  test("reports inherited missing README but rejects every new parent and leaf directory", () => {
    const files = records({ "README.md": orientation, "src/old/one.ts": "export const one = 1;", "src/new/child/two.ts": "export const two = 2;" });
    const report = inspectStructure({ files, basePaths: ["README.md", "src/old/one.ts"] });
    expect(report.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: "src/old/README.md", severity: "warning" }),
      expect.objectContaining({ path: "src/README.md", severity: "warning" }),
      expect.objectContaining({ path: "src/new/README.md", severity: "error" }),
      expect.objectContaining({ path: "src/new/child/README.md", severity: "error" }),
    ]));
  });

  test("rejects deletion or blanking of an existing README, including CRLF whitespace", () => {
    for (const content of [undefined, " \r\n\t"]) {
      const files = records({ "README.md": orientation, "src/one.ts": "one", ...(content === undefined ? {} : { "src/README.md": content }) });
      expect(inspectStructure({ files, basePaths: ["README.md", "src/README.md", "src/one.ts"] }).diagnostics)
        .toContainEqual(expect.objectContaining({ path: "src/README.md", rule: "governance/readme-required", severity: "error" }));
    }
  });

  test("strict mode gates existing README debt while metrics remain advisory", () => {
    const files = records({ "README.md": orientation, "src/one.ts": "one" });
    expect(inspectStructure({ files, basePaths: files.map((file) => file.path), strict: true }).summary.errors).toBe(1);
  });

  test("counts direct files independently of child content and excludes generated/vendor outputs", () => {
    const files = records({ "README.md": orientation, "src/README.md": orientation, "src/one.ts": "one", "src/child/README.md": orientation, "src/child/two.ts": "two", "src/generated/huge.ts": "generated", "src/generated-routes.ts": "generated", "tools/lint/anti-slop/rule.ts": "vendor" });
    const report = inspectStructure({ files, basePaths: files.map((file) => file.path) });
    expect(report.directories).toContainEqual(expect.objectContaining({ path: "src", files: 1, implementationFiles: 1 }));
    expect(report.directories.some((item) => /generated|anti-slop/.test(item.path))).toBe(false);
  });

  test("crowding warns at threshold plus one, not at the threshold", () => {
    const max = STRUCTURE_RULES["governance/directory-files"].max;
    for (const count of [max, max + 1]) {
      const files = records({ "README.md": orientation, ...Object.fromEntries(Array.from({ length: count }, (_, index) => [`file-${index}.ts`, "code"])) });
      const issues = inspectStructure({ files, basePaths: files.map((file) => file.path) }).diagnostics.filter((item) => item.rule === "governance/directory-files");
      expect(issues.length).toBe(count > max ? 1 : 0);
    }
  });

  test.each(["packages", "apps/fixture/clients"])("excludes regenerated SDK and CLI source in %s while retaining maintained tooling", (clientRoot) => {
    const generated = ["sdk", "admin-sdk", "cli", "admin-cli"].flatMap((name) => [
      [`${clientRoot}/${name}/src/index.ts`, "generated entry"],
      [`${clientRoot}/${name}/src/nested/types.ts`, "generated definitions"],
    ]);
    const maintained = ["packages/cli-runtime/index.mjs", "packages/tooling/src/codegen/api-clients/openapi.mjs", "packages/tooling/src/build/content/build.ts", "packages/tests/release.test.mjs", "packages/sdk-extension/src/index.ts"];
    const files = records({ "README.md": orientation, ...Object.fromEntries(generated), ...Object.fromEntries(maintained.map((path) => [path, "maintained"])) });
    const report = inspectStructure({ files, basePaths: files.map((file) => file.path) });
    expect(report.summary.files).toBe(maintained.length + 1);
    for (const [path] of generated) {
      expect(report.directories.some((item) => item.path === dirname(path))).toBe(false);
    }
    for (const path of maintained) {
      expect(report.directories).toContainEqual(expect.objectContaining({ path: dirname(path), hasReadme: false }));
    }
  });

  test.each(["src/db/migrations", "apps/fixture/db/migrations"])("excludes generated versions in %s while keeping the maintained history root and design", (migrationRoot) => {
    const files = records({
      "README.md": orientation,
      [`${migrationRoot}/README.md`]: orientation,
      [`${migrationRoot}/.docs/README.md`]: orientation,
      [`${migrationRoot}/.docs/review.md`]: "migration review method",
      [`${migrationRoot}/20261102215317_initial/migration.sql`]: "generated SQL",
      [`${migrationRoot}/0001_incremental/migration.sql`]: "generated SQL",
      [`${migrationRoot}/meta/snapshot.json`]: "generated snapshot",
    });
    const report = inspectStructure({ files, basePaths: [] });
    expect(report.summary.files).toBe(4);
    expect(report.directories.filter((item) => item.path.startsWith(migrationRoot)).map((item) => item.path)).toEqual([migrationRoot, `${migrationRoot}/.docs`]);
  });

  test("isolates application artifacts without hiding native tooling build implementations", () => {
    const maintained = "packages/tooling/src/build/content/build.ts";
    const artifacts = ["build/worker.ts", "apps/fixture/.build/host/index.ts", "apps/fixture/.cache/temp.ts", "apps/fixture/host/.wrangler/state.ts", "apps/fixture/host/worker-configuration.d.ts"];
    const files = records({ "README.md": orientation, [maintained]: "maintained", ...Object.fromEntries(artifacts.map((path) => [path, "generated"])) });
    const report = inspectStructure({ files, basePaths: [] });
    expect(report.summary.files).toBe(2);
    expect(report.directories).toContainEqual(expect.objectContaining({ path: dirname(maintained), implementationFiles: 1 }));
  });

  test("governs verification implementations and documents while excluding historical execution tasks", () => {
    const maintained = ["src/app/[locale]/_components/verification/captcha.tsx", "tools/design-system-workbench/prototype/modules/components/verification/browser.mjs", "docs/promotion/verification/scenarios.md"];
    const files = records({ "README.md": orientation, "tools/design-system-workbench/tasks/completed.md": "execution record", "tools/design-system-workbench/verification/foundations/browser-report.json": "execution evidence", ...Object.fromEntries(maintained.map((path) => [path, "maintained"])) });
    const report = inspectStructure({ files, basePaths: [] });
    expect(report.summary.files).toBe(maintained.length + 1);
    for (const path of maintained) {
      expect(report.diagnostics).toContainEqual(expect.objectContaining({ path: join(dirname(path), "README.md"), rule: "governance/readme-required", severity: "error" }));
    }
    expect(report.directories.some((item) => item.path.endsWith("/tasks"))).toBe(false);
    expect(report.directories.some((item) => item.path === "tools/design-system-workbench/verification/foundations")).toBe(false);
  });

  test("fragmentation excludes tests, stories and declarations and keeps the minimum sample", () => {
    const { minFiles, minAverageLines } = STRUCTURE_RULES["governance/directory-fragmentation"];
    for (const count of [minFiles - 1, minFiles]) {
      const files = records({ "README.md": orientation, "src/README.md": orientation, "src/large.test.ts": "test\n".repeat(500), "src/large.stories.tsx": "story\n".repeat(500), "src/large.d.ts": "type\n".repeat(500), ...Object.fromEntries(Array.from({ length: count }, (_, index) => [`src/file-${index}.ts`, "code\r\n\r\n"])) });
      const report = inspectStructure({ files, basePaths: files.map((file) => file.path) });
      expect(report.directories).toContainEqual(expect.objectContaining({ path: "src", averageLines: 1 }));
      expect(report.diagnostics.filter((item) => item.rule === "governance/directory-fragmentation").length).toBe(count >= minFiles ? 1 : 0);
    }
    const files = records({ "README.md": orientation, ...Object.fromEntries(Array.from({ length: minFiles }, (_, index) => [`file-${index}.ts`, "code\n".repeat(minAverageLines)])) });
    expect(inspectStructure({ files, basePaths: files.map((file) => file.path) }).diagnostics.some((item) => item.rule === "governance/directory-fragmentation")).toBe(false);
  });

  test("reviews source shapes rather than exempting declaration, framework or icon directory names", () => {
    const files = records({
      "README.md": orientation,
      "src/README.md": orientation,
      "src/contracts.ts": "import type { ReactNode } from 'react'; export interface ViewProps { children: ReactNode }",
      "src/forward.ts": "export { render } from './view';",
      "src/sitemap.ts": "import type { MetadataRoute } from 'next'; export default async function sitemap(): Promise<MetadataRoute.Sitemap> { return (await import('./build-sitemap')).buildSitemap() }",
      "src/glyph.tsx": "import { memo } from 'react'; export const Glyph = memo(({className,...props}) => { return (<svg className={className} {...props}><path d='M0 0' /></svg>) }); Glyph.displayName = 'Glyph';",
      "src/contracts-with-data.ts": "export interface State { active: boolean } export const initial = { active: true };",
      "src/forward-with-side-effect.ts": "import './register'; export { render } from './view';",
      "src/robots.ts": "import type { MetadataRoute } from 'next'; const disallowed = ['/private']; export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: '*', disallow: disallowed } } }",
      "src/asset-view.tsx": "export function AssetView({ kind }) { if (kind === 'vector') { return <svg><path d='M0 0' /></svg> } return <img alt='' /> }",
      "src/policy.ts": "export function accepts(value) { return value === 'allowed' }",
      "src/glyph-default.tsx": "import { memo } from 'react'; export const Glyph = memo(({className = chooseClass(),...props}) => { return (<svg className={className} {...props}><path d='M0 0' /></svg>) });",
      "src/glyph-dynamic.tsx": "import { memo } from 'react'; export const Glyph = memo(({className,...props}) => { return (<svg className={className} {...props}><path d={choosePath()} /></svg>) });",
    });
    const report = inspectStructure({ files, basePaths: files.map((file) => file.path) });
    const metric = report.directories.find((item) => item.path === "src");
    expect(metric?.implementationFiles).toBe(11);
    expect(metric?.fragmentationReview?.files).toBe(7);
    expect(metric?.fragmentationReview?.excludedFiles).toEqual([
      { path: "src/contracts.ts", classification: "type-only" },
      { path: "src/forward.ts", classification: "re-export" },
      { path: "src/sitemap.ts", classification: "framework-delegate" },
      { path: "src/glyph.tsx", classification: "static-svg" },
    ]);
    expect(report.diagnostics).toContainEqual(expect.objectContaining({ rule: "governance/directory-fragmentation", path: "src", message: expect.stringContaining("7 implementation files") }));
  });

  test("rejects a parser-recovered declaration instead of silently treating it as a harmless short file", () => {
    const files = records({ "README.md": orientation, ...Object.fromEntries(Array.from({ length: 5 }, (_, index) => [`src/broken-${index}.ts`, "export interface Broken {"])) });
    expect(() => inspectStructure({ files, basePaths: [] })).toThrow("Cannot classify malformed source: src/broken-0.ts");
  });

  test("warns once when maintained source exceeds either Unicode or nonempty-line budget", () => {
    const { maxNonemptyLines, maxUnicodeCodePoints } = STRUCTURE_RULES["governance/source-budget"];
    const files = records({
      "README.md": orientation,
      "src/line-boundary.ts": "line\n".repeat(maxNonemptyLines),
      "src/character-boundary.ts": "😀".repeat(maxUnicodeCodePoints),
      "tests/line-budget.test.ts": "line\n".repeat(maxNonemptyLines + 1),
      "src/contracts/public/character-budget.ts": "😀".repeat(maxUnicodeCodePoints + 1),
      "src/combined.ts": Array.from({ length: maxNonemptyLines + 1 }, () => "😀".repeat(51)).join("\n"),
    });
    const diagnostics = inspectStructure({ files, basePaths: files.map((file) => file.path) }).diagnostics.filter((item) => item.rule === "governance/source-budget");
    expect(diagnostics.map((item) => item.path)).toEqual(["tests/line-budget.test.ts", "src/contracts/public/character-budget.ts", "src/combined.ts"]);
    const combined = diagnostics.find((item) => item.path === "src/combined.ts");
    expect(combined?.message).toContain("nonempty lines");
    expect(combined?.message).toContain("Unicode code points");
    expect(diagnostics.every((item) => item.severity === "warning" && item.principle && item.suggestion && item.documentation === "docs/engineering-governance/structure.md#governancesource-budget")).toBe(true);
  });

  test("excludes declarations, generated trees, vendor code and controller process records from source budgets", () => {
    const oversized = "x".repeat(STRUCTURE_RULES["governance/source-budget"].maxUnicodeCodePoints + 1);
    const files = records({
      "README.md": orientation,
      "src/types.d.ts": oversized,
      "src/generated/schema.ts": oversized,
      "packages/sdk/src/generated.ts": oversized,
      "tools/lint/anti-slop/vendor.ts": oversized,
      ".controller/review/evidence.ts": oversized,
    });
    expect(inspectStructure({ files, basePaths: [] }).diagnostics.some((item) => item.rule === "governance/source-budget")).toBe(false);
  });

  test("README budgets count nonempty lines and Unicode code points, including a giant single paragraph", () => {
    const { maxLines, maxCharacters } = STRUCTURE_RULES["governance/readme-size"];
    for (const content of ["text\n\n".repeat(maxLines + 1), "文".repeat(maxCharacters + 1)]) {
      const report = inspectStructure({ files: records({ "README.md": content }), basePaths: [] });
      expect(report.diagnostics).toContainEqual(expect.objectContaining({ rule: "governance/readme-size", severity: "error" }));
    }
    expect(inspectStructure({ files: records({ "README.md": "😀".repeat(maxCharacters) }), basePaths: [] }).summary.errors).toBe(0);
  });

  test("uses Markdown links and references, ignores code examples and accepts local/global documentation", () => {
    const files = records({ "README.md": orientation, "src/README.md": "[local](.docs/design.md#model)\n[directory](.docs/)\n[parent](../)\n[global][design]\n[entry](../README.md)\n[code](one.ts)\n[generated](generated/types.ts)\n[external](https://example.test/)\n\n[design]: ../docs/design.md\n\n```md\n[example](missing.md)\n```", "src/.docs/README.md": "[design](design.md)", "src/.docs/design.md": "design", "docs/README.md": orientation, "docs/design.md": "design", "src/one.ts": "code", "src/generated/types.ts": "generated" });
    const report = inspectStructure({ files, basePaths: files.map((file) => file.path) });
    expect(report.diagnostics.filter((item) => /readme-(links|location)/.test(item.rule))).toEqual([]);
  });

  test("rejects foreign detailed docs, encoded broken links and links outside the tree", () => {
    const files = records({ "README.md": orientation, "src/README.md": "[foreign](other/design.md)\n[missing](missing%20file.md)\n[escape](../../outside.md)\n[private](other/.docs/design.md)\n[missing controller](../.controller/missing.md)", "src/other/design.md": "design", "src/other/.docs/design.md": "private design" });
    const report = inspectStructure({ files, basePaths: ["README.md"] });
    expect(report.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({ rule: "governance/readme-location", severity: "error", line: 1 }),
      expect.objectContaining({ rule: "governance/readme-links", severity: "error", line: 2 }),
      expect.objectContaining({ rule: "governance/readme-links", severity: "error", line: 3 }),
      expect.objectContaining({ rule: "governance/readme-location", severity: "error", line: 4 }),
      expect.objectContaining({ rule: "governance/readme-links", severity: "error", line: 5 }),
    ]));
  });

  test("allows real process-record links without adding excluded directories to inventory", () => {
    const files = records({
      "README.md": "[active task](.controller/engineering-governance/structure-review/task.md)",
      ".controller/engineering-governance/structure-review/task.md": "execution state",
      "tools/design-system-workbench/prototype/modules/editor/verification/README.md": "[execution task](../../../../tasks/editor.md)",
      "tools/design-system-workbench/tasks/editor.md": "workbench execution record",
    });
    const report = inspectStructure({ files, basePaths: [] });
    expect(report.summary.files).toBe(2);
    expect(report.directories.some((item) => item.path.startsWith(".controller") || item.path.includes("/tasks"))).toBe(false);
    expect(report.diagnostics.filter((item) => item.rule === "governance/readme-location")).toEqual([]);
    expect(report.diagnostics.filter((item) => item.rule === "governance/readme-links")).toEqual([]);
  });

  test.each(["packages", "apps/fixture/clients"])("keeps generated package manuals in %s generator-owned", (clientRoot) => {
    const files = records({
      "README.md": orientation,
      [`${clientRoot}/cli/README.md`]: "# CLI\n\n[generated commands](COMMANDS.md)\n\n" + "manual ".repeat(900),
      [`${clientRoot}/cli/COMMANDS.md`]: "generated command reference",
    });
    const report = inspectStructure({ files, basePaths: files.map((file) => file.path) });
    expect(report.diagnostics.some((item) => item.path === `${clientRoot}/cli/README.md` && /readme-(size|location)/.test(item.rule))).toBe(false);
    expect(report.diagnostics.some((item) => item.rule === "governance/readme-links" && item.path === `${clientRoot}/cli/README.md`)).toBe(false);
  });

  test("allows product Markdown and generation templates as source navigation while retaining design ownership", () => {
    const files = records({
      "README.md": orientation,
      "content/docs/en/README.md": "[article](guide.mdx)\n[plain Markdown](guide.md)",
      "content/docs/en/guide.mdx": "article source",
      "content/docs/en/guide.md": "article source",
      "packages/generation/README.md": "[template](sdk-readme.md)\n[design](design.md)",
      "packages/generation/sdk-readme.md": "consumer README template",
      "packages/generation/design.md": "misplaced design",
    });
    const report = inspectStructure({ files, basePaths: [] });
    expect(report.diagnostics.filter((item) => item.rule === "governance/readme-location")).toEqual([
      expect.objectContaining({ path: "packages/generation/README.md", line: 2 }),
    ]);
    expect(report.diagnostics.some((item) => item.rule === "governance/readme-links")).toBe(false);
  });

  test("does not silently pass empty discovery", () => {
    expect(() => inspectStructure({ files: [], basePaths: [] })).toThrow("No maintained files");
  });

  test("an empty baseline requires an orientation document at the repository root too", () => {
    expect(inspectStructure({ files: records({ "index.ts": "code" }), basePaths: [] }).diagnostics)
      .toContainEqual(expect.objectContaining({ path: "README.md", severity: "error" }));
  });
});

describe("structure CLI", () => {
  test("scoped checking keeps sibling budgets and global link destinations without reading unrelated bodies", () => {
    const root = gitFixture();
    write({ root, path: "src/old/README.md", content: "[reference](../other/reference.ts)" });
    write({ root, path: "src/old/sibling.ts", content: "😀".repeat(STRUCTURE_RULES["governance/source-budget"].maxUnicodeCodePoints + 1) });
    write({ root, path: "src/other/reference.ts", content: "unrelated body" });
    const paths = ["README.md", "src/README.md", "src/old/code.ts", "src/old/README.md", "src/old/sibling.ts", "src/other/reference.ts"];
    const scope = affectedDirectories(["src/old/code.ts"]);
    expect([...scope]).toEqual(["src/old", "src", "."]);
    const files = readStructureFiles({ root, paths, scope });
    expect(files.find((file) => file.path === "src/other/reference.ts")?.content).toBe("");
    const report = inspectStructure({ files, basePaths: paths, scope });
    expect(report.diagnostics).toContainEqual(expect.objectContaining({ path: "src/old/sibling.ts", rule: "governance/source-budget" }));
    expect(report.diagnostics.some((item) => item.rule === "governance/readme-links")).toBe(false);
    expect(report.directories.some((item) => item.path === "src/other")).toBe(false);
    expect(runCli({ root, args: ["--file", "src/old/code.ts", "--json"] }).status).toBe(0);
    expect(runCli({ root, args: ["--json"] }).status).toBe(1);
  }, CLI_TEST_TIMEOUT_MS);

  test("changed checking rejects removal of a tracked README and covers both sides of a rename", () => {
    const root = gitFixture();
    write({ root, path: "src/old/README.md", content: orientation });
    commit(root);
    unlinkSync(join(root, "src/old/README.md"));
    const removed = runCli({ root, args: ["--changed", "--json"] });
    expect(removed.status).toBe(1);
    expect(JSON.parse(removed.stdout).diagnostics).toContainEqual(expect.objectContaining({ path: "src/old/README.md", severity: "error" }));
    write({ root, path: "src/old/README.md", content: orientation });
    mkdirSync(join(root, "src/new"));
    execFileSync("git", ["-C", root, "mv", "src/old/code.ts", "src/new/code.ts"]);
    const renamed = runCli({ root, args: ["--changed", "--json"] });
    expect(renamed.status).toBe(1);
    expect(JSON.parse(renamed.stdout).directories.map((item: { path: string }) => item.path)).toEqual(expect.arrayContaining(["src/old", "src/new", "src", "."]));
    expect(JSON.parse(renamed.stdout).diagnostics).toContainEqual(expect.objectContaining({ path: "src/new/README.md", severity: "error" }));
  }, CLI_TEST_TIMEOUT_MS);

  test("discovers untracked directories, passes a repaired directory and fails strict inherited debt", () => {
    const root = gitFixture();
    write({ root, path: "src/new/file.ts", content: "export const value = 1;" });
    const rejected = runCli({ root, args: ["--json"] });
    expect(rejected.status).toBe(1);
    expect(JSON.parse(rejected.stdout).diagnostics).toContainEqual(expect.objectContaining({ path: "src/new/README.md", severity: "error" }));
    write({ root, path: "src/new/README.md", content: orientation });
    expect(runCli({ root, args: ["--json"] }).status).toBe(0);
    expect(runCli({ root, args: ["--strict"] }).status).toBe(1);
  }, CLI_TEST_TIMEOUT_MS);

  test("prints diagnostic principles, suggestions and rule links in text and JSON", () => {
    const root = gitFixture();
    write({ root, path: "src/old/oversized.ts", content: "😀".repeat(STRUCTURE_RULES["governance/source-budget"].maxUnicodeCodePoints + 1) });
    const json = runCli({ root, args: ["--json"] });
    const diagnostic = JSON.parse(json.stdout).diagnostics.find((item: { rule: string; path: string }) => item.rule === "governance/source-budget" && item.path === "src/old/oversized.ts");
    expect(diagnostic).toEqual(expect.objectContaining({
      principle: expect.any(String),
      suggestion: expect.any(String),
      documentation: "docs/engineering-governance/structure.md#governancesource-budget",
    }));
    const text = runCli({ root, args: [] });
    expect(text.stdout).toContain("Principle:");
    expect(text.stdout).toContain("Suggested action:");
    expect(text.stdout).toContain("Guidance: docs/engineering-governance/structure.md#governancesource-budget");
  }, CLI_TEST_TIMEOUT_MS);

  test("an explicit CI base catches a committed directory that HEAD alone considers inherited", () => {
    const root = gitFixture();
    const base = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    write({ root, path: "src/new/file.ts", content: "code" });
    commit(root);
    expect(runCli({ root, args: ["--json"] }).status).toBe(0);
    expect(runCli({ root, args: ["--base", base, "--json"] }).status).toBe(1);
  }, CLI_TEST_TIMEOUT_MS);

  test("rejects invalid references/options without a success-shaped JSON report", () => {
    const root = gitFixture();
    for (const args of [["--base", "missing-ref", "--json"], ["--base"], ["--unknown"]]) {
      const result = runCli({ root, args });
      expect(result.status).toBe(2);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Structure check failed:");
    }
  }, CLI_TEST_TIMEOUT_MS);

  test("ignores deleted paths and symlinks when loading the working tree", () => {
    const root = gitFixture();
    symlinkSync(join(root, "README.md"), join(root, "linked.md"));
    write({ root, path: "was-directory", content: "now a file" });
    expect(readStructureFiles({ root, paths: ["README.md", "linked.md", "deleted.ts", "was-directory/deleted.ts"] }).map((file) => file.path)).toEqual(["README.md"]);
  });
});

function records(contents: Record<string, string>) {
  return Object.entries(contents).map(([path, content]) => ({ path, content }));
}

function write({ root, path, content }: { root: string; path: string; content: string }) {
  const absolute = join(root, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, content);
}

function gitFixture() {
  const root = mkdtempSync(join(tmpdir(), "structure-governance-"));
  temporaryDirectories.push(root);
  execFileSync("git", ["-C", root, "init", "--quiet"]);
  write({ root, path: "README.md", content: orientation });
  write({ root, path: "src/README.md", content: orientation });
  write({ root, path: "src/old/code.ts", content: "code" });
  commit(root);
  return root;
}

function commit(root: string) {
  execFileSync("git", ["-C", root, "add", "."]);
  execFileSync("git", ["-C", root, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "fixture"]);
}

function runCli({ root, args }: { root: string; args: string[] }) {
  return spawnSync(process.execPath, [cli, "--root", root, ...args], { encoding: "utf8", env: { ...process.env, STRUCTURE_BASE_REF: "HEAD" }, timeout: CLI_PROCESS_TIMEOUT_MS });
}
