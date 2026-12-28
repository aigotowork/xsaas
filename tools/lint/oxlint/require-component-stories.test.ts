/** @aiPurpose Preserve real component coverage while excluding document, provider and narrow server-delegation boundaries. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseGovernanceLintConfig } from "../governance/rule-documentation.mjs";

interface StoryWarningCase {
  name: string;
  source?: string;
  file?: string;
  story?: string;
  import?: string;
  warnings: number;
}

const CASES: StoryWarningCase[] = [
  { name: "package-alias", file: "packages/saas-client/src/components/subject.tsx", story: "packages/saas-client/src/components/scenarios/compose.stories.tsx", import: "import { Screen } from '@xsaas/saas-client/components/subject.tsx';", warnings: 0 },
  { name: "app-alias", file: "apps/fixture/host/src/app/admin/_components/subject.tsx", story: "apps/fixture/host/src/app/admin/_components/scenarios/compose.stories.tsx", import: "import { Screen } from '@xsaas/app/host/src/app/admin/_components/subject.tsx';", warnings: 0 },
  { name: "missing", source: "export function Screen() { return <main />; }", warnings: 1 },
  { name: "arrow", source: "export const Screen = () => <main />;", warnings: 1 },
  { name: "async", source: "export async function Screen() { return <main />; }", warnings: 1 },
  { name: "server-delegation", source: "import 'server-only'; import { MediaTable, Alert } from './views'; export async function Loader() { const data = await read(); if (!data) { return <Alert message='Unavailable' />; } return <MediaTable media={data.media} />; }", warnings: 0 },
  { name: "server-arrow-delegation", source: "import 'server-only'; import { Table } from './views'; export const Loader = async () => { const data = await read(); return <Table data={data} />; };", warnings: 0 },
  { name: "server-inline-view", source: "import 'server-only'; export async function Screen() { const data = await read(); return <main>{data.title}</main>; }", warnings: 1 },
  { name: "server-intrinsic-import", source: "import 'server-only'; import { main } from './views'; export async function Screen() { await read(); return <main />; }", warnings: 1 },
  { name: "server-composition", source: "import 'server-only'; import { Card, Table } from './views'; export async function Screen() { const data = await read(); return <Card><Table data={data} /></Card>; }", warnings: 1 },
  { name: "server-loop-view", source: "import 'server-only'; import { Card } from './views'; export async function Screen() { const data = await read(); return data.map(row => <Card title={row.title} />); }", warnings: 1 },
  { name: "server-fragment-view", source: "import 'server-only'; import { Card } from './views'; export async function Screen() { const data = await read(); return <><Card title={data.title} /></>; }", warnings: 0 },
  { name: "server-fragment-delegation", source: "import 'server-only'; import { JsonLd, ListView } from './views'; export async function Screen() { const data = await read(); return <>\n<JsonLd graph={data.graph} />\n<ListView data={data} />\n</>; }", warnings: 0 },
  { name: "server-fragment-text", source: "import 'server-only'; import { Card } from './views'; export async function Screen() { await read(); return <>Ready<Card /></>; }", warnings: 1 },
  { name: "server-fragment-intrinsic", source: "import 'server-only'; import { Card } from './views'; export async function Screen() { await read(); return <><h2>Heading</h2><Card /></>; }", warnings: 1 },
  { name: "server-fragment-expression", source: "import 'server-only'; import { Card } from './views'; export async function Screen() { const data = await read(); return <>{data.title}<Card /></>; }", warnings: 1 },
  { name: "server-fragment-nesting", source: "import 'server-only'; import { Card } from './views'; export async function Screen() { await read(); return <><><Card /></></>; }", warnings: 1 },
  { name: "server-fragment-empty", source: "import 'server-only'; export async function Screen() { await read(); return <></>; }", warnings: 1 },
  { name: "server-fragment-local", source: "import 'server-only'; import { Card } from './views'; function LocalView() { return <p />; } export async function Screen() { await read(); return <><Card /><LocalView /></>; }", warnings: 1 },
  { name: "server-fragment-nested-prop", source: "import 'server-only'; import { Card, Badge } from './views'; export async function Screen() { await read(); return <><Card extra={<Badge />} /></>; }", warnings: 1 },
  { name: "server-event-handler", source: "import 'server-only'; import { Card } from './views'; export async function Screen() { const data = await read(); return <Card onClick={data.handler} />; }", warnings: 1 },
  { name: "server-event-callback", source: "import 'server-only'; import { Card } from './views'; export async function Screen() { await read(); return <Card onClick={() => submit()} />; }", warnings: 1 },
  { name: "server-loop-return", source: "import 'server-only'; import { Card } from './views'; export async function Screen() { for (const item of await read()) { return <Card data={item} />; } }", warnings: 1 },
  { name: "server-prop-view", source: "import 'server-only'; import { Card, Badge } from './views'; export async function Screen() { const data = await read(); return <Card extra={<Badge title={data.title} />} />; }", warnings: 1 },
  { name: "server-local-view", source: "import 'server-only'; function LocalView() { return <main />; } export async function Screen() { await read(); return <LocalView />; }", warnings: 1 },
  { name: "server-no-await", source: "import 'server-only'; import { Card } from './views'; export async function Screen() { return <Card title='Ready' />; }", warnings: 1 },
  { name: "unmarked-delegation", source: "import { Card } from './views'; export async function Screen() { const data = await read(); return <Card data={data} />; }", warnings: 1 },
  { name: "server-client-conflict", source: "'use client'; import 'server-only'; import { Card } from './views'; export async function Screen() { const data = await read(); return <Card data={data} />; }", warnings: 1 },
  { name: "static-suspense", source: "import 'server-only'; import { Suspense } from 'react'; import { View } from './views'; export function Boundary() { return <Suspense fallback={null}><View area='billing' /></Suspense>; }", warnings: 0 },
  { name: "static-suspense-alias", source: "import 'server-only'; import { Suspense as Boundary } from 'react'; import { View } from './views'; export const Loader = () => { return <Boundary fallback={null}><View disabled /></Boundary>; };", warnings: 0 },
  { name: "suspense-visible-fallback", source: "import 'server-only'; import { Suspense } from 'react'; import { View } from './views'; export function Boundary() { return <Suspense fallback={<p>Loading</p>}><View /></Suspense>; }", warnings: 1 },
  { name: "suspense-unknown-fallback", source: "import 'server-only'; import { Suspense } from 'react'; import { View } from './views'; export function Boundary() { return <Suspense fallback={fallback}><View /></Suspense>; }", warnings: 1 },
  { name: "suspense-intrinsic", source: "import 'server-only'; import { Suspense } from 'react'; export function Boundary() { return <Suspense fallback={null}><main /></Suspense>; }", warnings: 1 },
  { name: "suspense-composition", source: "import 'server-only'; import { Suspense } from 'react'; import { View } from './views'; export function Boundary() { return <Suspense fallback={null}><View /><View /></Suspense>; }", warnings: 1 },
  { name: "suspense-render-prop", source: "import 'server-only'; import { Suspense } from 'react'; import { View } from './views'; export function Boundary() { return <Suspense fallback={null}><View render={() => 'Own UI'} /></Suspense>; }", warnings: 1 },
  { name: "suspense-shadowed-binding", source: "import 'server-only'; import { Suspense } from 'react'; import { View } from './views'; export function Boundary({ Suspense }) { return <Suspense fallback={null}><View /></Suspense>; }", warnings: 1 },
  { name: "suspense-lookalike", source: "import 'server-only'; import { Suspense, View } from './views'; export function Boundary() { return <Suspense fallback={null}><View /></Suspense>; }", warnings: 1 },
  { name: "suspense-type-only", source: "import 'server-only'; import { type Suspense } from 'react'; import { View } from './views'; export function Boundary() { return <Suspense fallback={null}><View /></Suspense>; }", warnings: 1 },
  { name: "suspense-dynamic-child-prop", source: "import 'server-only'; import { Suspense } from 'react'; import { View } from './views'; export function Boundary() { return <Suspense fallback={null}><View area={area} /></Suspense>; }", warnings: 1 },
  { name: "suspense-unmarked", source: "import { Suspense } from 'react'; import { View } from './views'; export function Boundary() { return <Suspense fallback={null}><View /></Suspense>; }", warnings: 1 },
  { name: "suspense-client", source: "'use client'; import 'server-only'; import { Suspense } from 'react'; import { View } from './views'; export function Boundary() { return <Suspense fallback={null}><View /></Suspense>; }", warnings: 1 },
  { name: "suspense-additional-code", source: "import 'server-only'; import { Suspense } from 'react'; import { View } from './views'; export function Boundary() { const data = read(); return <Suspense fallback={null}><View /></Suspense>; }", warnings: 1 },
  { name: "alias", source: "function Screen() { return <main />; } export { Screen as Page };", warnings: 1 },
  { name: "default", source: "export default () => <main />;", warnings: 1 },
  { name: "wrapper", source: "export const Screen = memo(() => <main />);", warnings: 1 },
  { name: "helper", source: "export function calculate() { return 1; }", warnings: 0 },
  { name: "private", source: "function Screen() { return <main />; }", warnings: 0 },
  { name: "type", source: "export interface Screen { title: string }", warnings: 0 },
  { name: "reexport", source: "export { Screen } from './other';", warnings: 0 },
  { name: "colocated", story: "subject.stories.tsx", import: "import { Screen } from './subject';", warnings: 0 },
  { name: "nested", story: "scenarios/page.stories.tsx", import: "import { Screen } from '../subject';", warnings: 0 },
  { name: "wrong-subject", story: "subject.stories.tsx", import: "import { Other } from './other';", warnings: 1 },
  { name: "external-subject", story: "subject.stories.tsx", import: "import { Screen } from 'subject';", warnings: 1 },
  { name: "type-only", story: "subject.stories.tsx", import: "import type { Screen } from './subject';", warnings: 1 },
  { name: "inline-type-only", story: "subject.stories.tsx", import: "import { type Screen } from './subject';", warnings: 1 },
  { name: "mixed-import", story: "subject.stories.tsx", import: "import { type Input, Screen } from './subject';", warnings: 0 },
  { name: "comment-only", story: "subject.stories.tsx", import: "// import { Screen } from './subject';", warnings: 1 },
  { name: "preview-only", story: "subject.preview.tsx", import: "import { Screen } from './subject';", warnings: 1 },
  { name: "preview-support", file: "subject.preview.tsx", source: "export function Screen() { return <main />; }", warnings: 0 },
  { name: "shared-catalogue", file: "src/design-system/components/actions/subject.tsx", story: "src/design-system/scenarios/catalogue.stories.tsx", import: "import { Screen } from '../components/actions/subject';", warnings: 0 },
  { name: "sibling-composition", file: "src/design-system/components/actions/subject.tsx", story: "src/design-system/components/overlays/dialog.stories.tsx", import: "import { Screen } from '../actions/subject';", warnings: 0 },
  { name: "component-composition", file: "src/app/admin/_components/actions/subject.tsx", story: "src/app/admin/_components/dialogs/compose.stories.tsx", import: "import { Screen } from '../actions/subject';", warnings: 0 },
  { name: "different-owner", file: "src/app/admin/_components/subject.tsx", story: "src/app/settings/_components/subject.stories.tsx", import: "import { Screen } from '../../../admin/_components/subject';", warnings: 1 },
  { name: "alias-import", file: "src/components/subject.tsx", story: "src/components/scenarios/compose.stories.tsx", import: "import { Screen } from '@/components/subject';", warnings: 0 },
  { name: "document-shell", source: "export function Document() { return <html><body><main /></body></html>; }", warnings: 0 },
  { name: "provider-only", source: "export function Theme({ children }) { return <ThemeProvider>{children}</ThemeProvider>; }", warnings: 0 },
  { name: "context-only", source: "export function Theme({ children }) { return <Context.Provider>{children}</Context.Provider>; }", warnings: 0 },
  { name: "provider-controls", source: "export function Theme({ children }) { return <ThemeProvider><button>Toggle</button>{children}</ThemeProvider>; }", warnings: 1 },
  { name: "provider-text", source: "export function Theme() { return <ThemeProvider>Ready</ThemeProvider>; }", warnings: 1 },
  { name: "provider-value", source: "export function Theme({ message }) { return <ThemeProvider>{message}</ThemeProvider>; }", warnings: 1 },
];

const SCOPED_FILES = [
  "packages/saas-client/src/components/subject.tsx",
  "packages/ui/src/components/actions/subject.tsx",
  "apps/fixture/host/src/app/admin/_components/subject.tsx",
  "apps/fixture/host/src/app/admin/_components/blocks/subject.tsx",
  "src/app/admin/page.tsx",
  "src/app/admin/layout.tsx",
  "src/app/admin/_layouts/subject.tsx",
];

describe("Storybook adoption warning against parsed TSX", () => {
  let directory: string;
  let diagnostics: { filename: string; severity: string; code: string }[];
  let exitCode: number | null;
  let scopedDiagnostics: { filename: string }[];
  beforeAll(() => {
    directory = realpathSync(mkdtempSync(join(tmpdir(), "component-stories-")));
    for (const item of CASES) {
      const subject = join(directory, item.name, item.file ?? "subject.tsx");
      mkdirSync(dirname(subject), { recursive: true });
      writeFileSync(subject, item.source ?? "export function Screen() { return <main />; }");
      if (item.story) {
        const story = join(directory, item.name, item.story);
        mkdirSync(dirname(story), { recursive: true });
        writeFileSync(story, item.import + "\nexport default {}; export const Ready = {};");
      }
      if (item.name === "sibling-composition") {
        writeFileSync(join(dirname(subject), "uncovered.tsx"), "export function Uncovered() { return <button />; }");
      }
    }
    const plugin = join(directory, "plugin.mjs");
    writeFileSync(plugin, `import { requireComponentStoriesRule } from ${JSON.stringify(resolve("tools/lint/oxlint/require-component-stories.js"))}; export default { meta: { name: 'adoption' }, rules: { 'require-component-stories': requireComponentStoriesRule } };`);
    const config = join(directory, "oxlint.json");
    writeFileSync(config, JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [{ name: "adoption", specifier: plugin }],
      rules: { "adoption/require-component-stories": "warn" },
    }));
    const run = spawnSync(resolve("node_modules/.bin/oxlint"), ["--config", config, "--no-ignore", "--threads", "1", "--format", "json", directory], { encoding: "utf8", timeout: 30_000 });
    if (run.error) {
      throw run.error;
    }
    exitCode = run.status;
    diagnostics = JSON.parse(run.stdout).diagnostics;

    const scoped = join(directory, "scope");
    for (const file of SCOPED_FILES) {
      mkdirSync(dirname(join(scoped, file)), { recursive: true });
      writeFileSync(join(scoped, file), "export function Screen() { return <main />; }");
    }
    const rootConfig = parseGovernanceLintConfig(readFileSync(resolve(".oxlintrc.json"), "utf8"));
    const configuredScope = rootConfig.overrides.find((override: { rules?: Record<string, unknown> }) => override.rules?.["project/require-component-stories"]);
    const scopedConfig = join(scoped, "oxlint.json");
    writeFileSync(scopedConfig, JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [{ name: "adoption", specifier: plugin }],
      overrides: [{ files: configuredScope.files, rules: { "adoption/require-component-stories": "warn" } }],
    }));
    const scopedRun = spawnSync(resolve("node_modules/.bin/oxlint"), ["--config", scopedConfig, "--no-ignore", "--threads", "1", "--format", "json", "."], { cwd: scoped, encoding: "utf8", timeout: 30_000 });
    if (scopedRun.error || scopedRun.status !== 0) {
      throw scopedRun.error ?? new Error(scopedRun.stderr || scopedRun.stdout);
    }
    scopedDiagnostics = JSON.parse(scopedRun.stdout).diagnostics;
  });
  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });
  it("keeps lint successful when only warnings are reported", () => {
    expect(exitCode).toBe(0);
    expect(diagnostics.every((item) => item.severity === "warning")).toBe(true);
  });
  it.each(CASES)("$name", ({ name, file, warnings }) => {
    const reported = diagnostics.filter((item) => resolve(item.filename) === join(directory, name, file ?? "subject.tsx"));
    expect(reported).toHaveLength(warnings);
    expect(reported.every((item) => item.code.includes("require-component-stories"))).toBe(true);
  });
  it("checks shared and page-local UI without requiring route or layout stories", () => {
    expect(scopedDiagnostics.map((item) => item.filename).sort()).toEqual(SCOPED_FILES.slice(0, 4).sort());
  });
  it("keeps uncovered siblings visible when a composition covers another component", () => {
    const uncovered = join(directory, "sibling-composition/src/design-system/components/actions/uncovered.tsx");
    expect(diagnostics.filter((item) => resolve(item.filename) === uncovered)).toHaveLength(1);
  });
});
