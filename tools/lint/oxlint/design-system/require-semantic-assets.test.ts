/** @aiPurpose Check semantic asset warning boundaries and real TSX parser integration. */
import path from "node:path";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

import { requireSemanticAssetsRule } from "./require-semantic-assets.js";

const root = fileURLToPath(new URL("../../../..", import.meta.url));

describe("require-semantic-assets", () => {
  it.each(["lucide-react", "react-icons", "@tabler/icons-react", "@icons-pack/react-simple-icons", "@lucide/icons"])("warns on direct themeable icon imports from %s", (moduleName) => {
    expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal(moduleName) }) })).toHaveLength(1);
  });

  it("warns on a direct import of an editor glyph in a consumer", () => {
    expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal("@xsaas/ui/editor/icons/commands/check-icon.tsx") }) }))
      .toHaveLength(1);
  });

  it("resolves normalized canonical workspace icon imports before applying ownership", () => {
    expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal("@xsaas/ui/editor/controls/../icons/commands/check-icon.tsx") }), filename: "packages/saas-client/src/components/consumer.tsx" }))
      .toHaveLength(1);
  });

  it.each(["./background.webp", "@/assets/brand.svg?url", "../artwork/photo.avif"])(
    "warns on a direct image or SVG import %s", (moduleName) => {
      expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal(moduleName) }) })).toHaveLength(1);
    },
  );

  it("warns when a shared consumer imports the raw Logo instead of its brand asset", () => {
    const specifier = { type: "ImportSpecifier", imported: identifier("Logo"), importKind: "value" };
    expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal("@xsaas/app/host/src/app/[locale]/_components/site-navigation/logo.tsx"), specifiers: [specifier] }) })).toHaveLength(1);
  });

  it("keeps the composite LogoLockup as a component rather than treating it as artwork", () => {
    const specifier = { type: "ImportSpecifier", imported: identifier("LogoLockup"), importKind: "value" };
    expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal("@xsaas/app/host/src/app/[locale]/_components/site-navigation/logo.tsx"), specifiers: [specifier] }) })).toHaveLength(0);
  });

  it("warns on fixed public image sources, but leaves dynamic content paths to their owner", () => {
    const fixed = attribute({ name: "src", value: literal("/brand/mark.svg") });
    const dynamic = attribute({ name: "src", value: expression(identifier("record.imageUrl")) });
    expect(reports({ visitorName: "JSXAttribute", node: fixed })).toHaveLength(1);
    expect(reports({ visitorName: "JSXAttribute", node: dynamic })).toHaveLength(0);
  });

  it.each([
    { name: "src", value: expression(literal("/brand/mark.svg")) },
    { name: "src", value: literal("data:image/svg+xml,%3Csvg%3E") },
    { name: "srcSet", value: literal("/small.webp 1x, /large.webp 2x") },
    { name: "poster", value: literal("/poster.avif") },
  ])("warns on literal media in $name", ({ name, value }) => {
    expect(reports({ visitorName: "JSXAttribute", node: attribute({ name, value }) })).toHaveLength(1);
  });

  it("warns on fixed CDN images without a file extension in an actual image element", () => {
    const image = attribute({ name: "src", value: literal("https://images.example.test/asset-id/public") });
    image.parent = { name: jsxIdentifier("img") };
    expect(reports({ visitorName: "JSXAttribute", node: image })).toHaveLength(1);
  });

  it("warns on inline artwork and externally sourced sprite cells", () => {
    const svg = { type: "JSXOpeningElement", name: jsxIdentifier("svg"), attributes: [] };
    const href = attribute({ name: "href", value: literal("/icons.svg#check") });
    href.parent = { name: jsxIdentifier("use") };
    expect(reports({ visitorName: "JSXOpeningElement", node: svg })).toHaveLength(1);
    expect(reports({ visitorName: "JSXAttribute", node: href })).toHaveLength(1);
  });

  it("does not mistake an anchor to an SVG page for an embedded image", () => {
    const href = attribute({ name: "href", value: literal("/docs/export.svg") });
    href.parent = { name: jsxIdentifier("a") };
    expect(reports({ visitorName: "JSXAttribute", node: href })).toHaveLength(0);
  });

  it.each([
    "src/design-system/assets/families/icons.ts",
    "src/design-system/editor/icons/commands/check-icon.tsx",
    "src/design-system/assets/families/brand-mark.tsx",
  ])("allows canonical resource owners to define their SVG sources in %s", (filename) => {
    expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal("lucide-react") }), filename })).toHaveLength(0);
    expect(reports({ visitorName: "JSXOpeningElement", node: { type: "JSXOpeningElement", name: jsxIdentifier("svg"), attributes: [] }, filename })).toHaveLength(0);
  });

  it("ignores support stories and type-only imports", () => {
    expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal("lucide-react") }), filename: "src/design-system/components/button.stories.tsx" }))
      .toHaveLength(0);
    expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal("lucide-react"), importKind: "type" }) })).toHaveLength(0);
    const typeSpecifier = { type: "ImportSpecifier", imported: identifier("LucideIcon"), importKind: "type" };
    expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal("lucide-react"), specifiers: [typeSpecifier] }) })).toHaveLength(0);
  });

  it("resolves a relative editor-icon path from its actual consumer", () => {
    const consumer = "src/design-system/editor/controls/formatting/link-popover/link-popover.tsx";
    const target = path.relative(path.resolve(root, path.dirname(consumer)), path.resolve(root, "src/design-system/editor/icons/content/link-icon.tsx"));
    expect(reports({ visitorName: "ImportDeclaration", node: declaration({ source: literal(`./${target}`) }), filename: consumer })).toHaveLength(1);
  });

  it("emits warnings from real parsed TSX without flagging dynamic images or type imports", async () => {
    const directory = await mkdtemp(path.join(root, "packages/ui/src/.asset-lint-probe-"));
    try {
      const pluginPath = path.join(directory, "plugin.mjs");
      const configPath = path.join(directory, "oxlint.json");
      const sourcePath = path.join(directory, "consumer.tsx");
      const ruleUrl = pathToFileURL(path.join(root, "tools/lint/oxlint/design-system/require-semantic-assets.js")).href;
      await writeFile(pluginPath, `import { requireSemanticAssetsRule } from ${JSON.stringify(ruleUrl)};\nexport default { rules: { 'require-semantic-assets': requireSemanticAssetsRule } };\n`);
      await writeFile(configPath, JSON.stringify({ categories: { correctness: "off" },
        jsPlugins: [{ name: "asset-probe", specifier: pluginPath }],
        rules: { "asset-probe/require-semantic-assets": "warn" } }));
      await writeFile(sourcePath, `import { Plus, type LucideIcon } from "lucide-react";
import type { SVGProps } from "react";
export function Example({ imageUrl }: { imageUrl: string }) {
  return <><Plus /><svg /><img src="/hero.svg" /><img src={"/hero.webp"} />
    <img src={imageUrl} /><use href="/icons.svg#check" /><a href="/export.svg">Download</a>
    <img srcSet="/small.webp 1x, /large.webp 2x" /><video poster="/poster.avif" />
    <img src="data:image/svg+xml,%3Csvg%3E" /><img src="https://images.example.test/asset-id/public" /></>;
}`);
      const run = promisify(execFile);
      const { stdout } = await run(path.join(root, "node_modules/.bin/oxlint"), [
        "--no-ignore", "--config", configPath, "--format", "json", sourcePath,
      ], { cwd: root, timeout: 20_000 });
      const report: { diagnostics: Array<{ severity: string; code: string }> } = JSON.parse(stdout);
      expect(report.diagnostics).toHaveLength(9);
      expect(report.diagnostics.every((diagnostic) => diagnostic.severity === "warning")).toBe(true);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }, 30_000);
});

function reports({ visitorName, node, filename = "src/design-system/components/button.tsx" }: {
  visitorName: "ImportDeclaration" | "JSXAttribute" | "JSXOpeningElement";
  node: Record<string, unknown>;
  filename?: string;
}) {
  const messages: Array<{ node: unknown; message: string }> = [];
  const visitor = requireSemanticAssetsRule.create({
    filename: path.resolve(root, filename),
    report: (report: { node: unknown; message: string }) => messages.push(report),
  });
  const visit = visitor[visitorName];
  if (typeof visit === "function") {
    visit(node);
  }
  return messages;
}

function declaration({ source, specifiers = [], importKind = "value" }: { source: unknown; specifiers?: unknown[]; importKind?: string }) {
  return { type: "ImportDeclaration", source, specifiers, importKind };
}

function attribute({ name, value }: { name: string; value: unknown }): Record<string, unknown> {
  return { type: "JSXAttribute", name: jsxIdentifier(name), value };
}

function identifier(name: string) {
  return { type: "Identifier", name };
}

function jsxIdentifier(name: string) {
  return { type: "JSXIdentifier", name };
}

function literal(value: string) {
  return { type: "Literal", value };
}

function expression(value: unknown) {
  return { type: "JSXExpressionContainer", expression: value };
}
