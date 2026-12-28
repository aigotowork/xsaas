import { afterEach, describe, expect, test } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { clientUsage, scopeEntries } from "@xsaas/tooling/i18n/client-usage.mjs";

const fixtureRoots: string[] = [];
const DESCRIPTORS = [
  'export const commonMessages: unknown = { namespace: "Client.Common" };',
  'export const billingMessages: unknown = { namespace: "Client.Dashboard.Billing" };',
  'export const inboxMessages: unknown = { namespace: "Client.Admin.MailInbox" };',
].join("\n");

afterEach(() => {
  for (const root of fixtureRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("provider source graph classification", () => {
  test("follows lazy checkout after prose imports without following erased types or quoted examples", () => {
    const root = sourceFixture({
      "entry.tsx": [
        'import { lazy } from "react";',
        '// A static import would eagerly load checkout; import("./ghost") is only prose.',
        'const Payment = lazy(async () => ({ default: (await import("./payment")).Payment }));',
        'import type { WorkspaceKind } from "./types";',
        'export { Status } from "./status";',
        'const documentation = \'import("./ghost")\';',
      ].join("\n"),
      "payment.tsx": [
        'import { billingMessages as paymentCopy } from "./generated/i18n/messages";',
        "export function Payment() { return useMessages(paymentCopy); }",
      ].join("\n"),
      "status.tsx": 'export function Status() { return useTranslations("Client.Common"); }',
      "types.ts": 'export interface WorkspaceKind {} const copy = useMessages(inboxMessages);',
      "ghost.tsx": 'const copy = useMessages(inboxMessages);',
    });
    const result = clientUsage({ root, entries: [path.join(root, "entry.tsx")] });

    expect(result.namespaces).toEqual(["Common", "Dashboard.Billing"]);
    expect(result.files).toContain(path.join(root, "payment.tsx"));
    expect(result.files).toContain(path.join(root, "status.tsx"));
    expect(result.files).not.toContain(path.join(root, "types.ts"));
    expect(result.files).not.toContain(path.join(root, "ghost.tsx"));
  });

  test("keeps host fallback supply outside independently scanned SPA provider entries", () => {
    const root = sourceFixture({
      "host.tsx": [
        'import { Loading } from "./loading";',
        'const Product = import("./product");',
        'const Admin = import("./admin");',
      ].join("\n"),
      "loading.tsx": "export function Loading() { return useMessages(commonMessages); }",
      "product.tsx": "export function Product() { return useMessages(billingMessages); }",
      "admin.tsx": "export function Admin() { return useMessages(inboxMessages); }",
      "unused.tsx": "export function Unused() { return useTranslations('Client.Errors'); }",
    });
    const entries = [path.join(root, "host.tsx")];
    const boundaryPaths = ["product.tsx", "admin.tsx"].map((entry) => path.join(root, entry));
    const rootSupply = clientUsage({ root, entries, boundaryPaths });
    const entireGraph = clientUsage({ root, entries });

    expect(rootSupply.namespaces).toEqual(["Common"]);
    expect(rootSupply.files).toContain(path.join(root, "loading.tsx"));
    for (const entry of boundaryPaths) {
      expect(rootSupply.files).not.toContain(entry);
    }
    expect(entireGraph.namespaces).toEqual(["Admin.MailInbox", "Common", "Dashboard.Billing"]);
    expect(entireGraph.files).not.toContain(path.join(root, "unused.tsx"));
    expect(clientUsage({ root, entries: [boundaryPaths[0]] }).namespaces).toEqual(["Dashboard.Billing"]);
    expect(clientUsage({ root, entries: [boundaryPaths[1]] }).namespaces).toEqual(["Admin.MailInbox"]);
  });

  test("follows side-effect, default/mixed value and live export edges while erasing type-only declarations", () => {
    const root = sourceFixture({
      "entry.tsx": [
        'import "./effect";',
        'import DefaultValue, { type MixedType } from "./mixed";',
        'import { type OnlyType } from "./named-types";',
        'import type { WholeType } from "./whole-types";',
        'export { type OnlyType } from "./export-types";',
        'export type * from "./export-star-types";',
        'export { type MixedType, LiveValue } from "./live-export";',
        'export * from "./star-export";',
      ].join("\n"),
      "effect.ts": 'useMessages(commonMessages);',
      "mixed.ts": 'useMessages(billingMessages);',
      "live-export.ts": 'useTranslations("Client.Exports.Live");',
      "star-export.ts": 'useTranslations("Client.Exports.Star");',
      "named-types.ts": 'useMessages(inboxMessages);',
      "whole-types.ts": 'useMessages(inboxMessages);',
      "export-types.ts": 'useMessages(inboxMessages);',
      "export-star-types.ts": 'useMessages(inboxMessages);',
    });
    const result = clientUsage({ root, entries: [path.join(root, "entry.tsx")] });
    expect(result.namespaces).toEqual(["Common", "Dashboard.Billing", "Exports.Live", "Exports.Star"]);
    expect(result.files).toEqual(new Set(["entry.tsx", "effect.ts", "mixed.ts", "live-export.ts", "star-export.ts"].map((file) => path.join(root, file))));
  });

  test("retains nested literal lazy imports and direct/aliased descriptors without treating dynamic expressions as edges", () => {
    const root = sourceFixture({
      "entry.tsx": [
        'import { billingMessages as priceCopy } from "./generated/i18n/messages";',
        'wrap(useMessages(priceCopy));',
        'useMessages(commonMessages);',
        'runtime.useMessages(inboxMessages);',
        'useMessages(unknownDescriptor); useMessages();',
        'runtime.load(() => import(`./template`));',
        'const target = "./ghost"; import(target); import(`./${target}`);',
        'useTranslations("Server.Private"); useTranslations(target);',
        'const example = "useTranslations(\\\"Client.Examples\\\")";',
      ].join("\n"),
      "template.tsx": 'wrap(useTranslations(`Client.Lazy.Template`));',
      "ghost.tsx": 'useMessages(inboxMessages);',
    });
    const result = clientUsage({ root, entries: [path.join(root, "entry.tsx")] });
    expect(result.namespaces).toEqual(["Common", "Dashboard.Billing", "Lazy.Template"]);
    expect(result.files).toContain(path.join(root, "template.tsx"));
    expect(result.files).not.toContain(path.join(root, "ghost.tsx"));
  });

  test("cached file facts retain their import edges when followImports changes", () => {
    const root = sourceFixture({
      "entry.tsx": 'import "./child"; useMessages(commonMessages);',
      "child.tsx": 'useMessages(billingMessages);',
    });
    const entries = [path.join(root, "entry.tsx")];
    const local = clientUsage({ root, entries, followImports: false });
    expect(local.namespaces).toEqual(["Common"]);
    expect(local.files).toEqual(new Set(entries));
    const recursive = clientUsage({ root, entries });
    expect(recursive.namespaces).toEqual(["Common", "Dashboard.Billing"]);
    expect(recursive.files).toEqual(new Set([...entries, path.join(root, "child.tsx")]));
    expect(clientUsage({ root, entries, followImports: false })).toEqual(local);
  });

  test("nested route providers retain their own seeds while parent and sibling graphs stay separate", () => {
    const root = sourceFixture({
      "root.tsx": 'const Marketing = import("./marketing/layout"); const copy = useMessages(commonMessages);',
      "marketing/layout.tsx": [
        'const Blog = import("./blog/page");',
        'const Docs = import("./docs/page");',
        'const copy = useMessages(commonMessages);',
      ].join("\n"),
      "marketing/blog/page.tsx": 'const Post = import("./post");',
      "marketing/blog/post.tsx": 'const copy = useTranslations("Client.Blog.PostNotFound");',
      "marketing/blog/tags.tsx": 'const copy = useMessages(commonMessages);',
      "marketing/docs/page.tsx": [
        'export { Navigation } from "./navigation";',
        'const Reference = import("./api/reference");',
        'const Search = import("../../shared/docs-search");',
      ].join("\n"),
      "marketing/docs/navigation.tsx": 'export function Navigation() { return useTranslations("Client.Docs.Navigation"); }',
      "marketing/docs/api/reference.tsx": 'const copy = useTranslations("Client.Docs.ApiReference");',
      "shared/docs-search.tsx": 'const copy = useTranslations("Client.Docs.Search");',
    });
    const scopes = {
      root: { entryPaths: ["root.tsx"], namespaces: ["Common"] },
      marketing: { entryPaths: ["marketing"], namespaces: ["Common"] },
      blog: { entryPaths: ["marketing/blog"], namespaces: ["Blog.PostNotFound", "Common"] },
      docs: { entryPaths: ["marketing/docs"], namespaces: ["Docs.ApiReference", "Docs.Navigation", "Docs.Search"] },
    };
    const graphs = Object.fromEntries(Object.entries(scopes).map(([name, scope]) => {
      const entries = scopeEntries({ scope, scopes, root });
      const boundaryPaths = Object.entries(scopes)
        .filter(([candidate]) => candidate !== name)
        .flatMap(([, candidate]) => candidate.entryPaths.map((entry) => path.join(root, entry)));
      const usage = clientUsage({ root, entries, boundaryPaths });
      expect(usage.namespaces, `${name} provider supply`).toEqual(scope.namespaces);
      return [name, usage] as const;
    }));

    expect(graphs.blog.files).toContain(path.join(root, "marketing/blog/post.tsx"));
    expect(graphs.docs.files).toContain(path.join(root, "marketing/docs/api/reference.tsx"));
    expect(graphs.docs.files).toContain(path.join(root, "shared/docs-search.tsx"));
    for (const file of ["marketing/blog/post.tsx", "marketing/docs/api/reference.tsx", "shared/docs-search.tsx"]) {
      expect(graphs.marketing.files).not.toContain(path.join(root, file));
      expect(graphs.root.files).not.toContain(path.join(root, file));
    }
    expect(graphs.blog.files).not.toContain(path.join(root, "marketing/docs/api/reference.tsx"));
    expect(graphs.docs.files).not.toContain(path.join(root, "marketing/blog/post.tsx"));
  });
});

function sourceFixture(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "i18n-provider-graph-"));
  fixtureRoots.push(root);
  for (const [relative, content] of Object.entries({ "generated/i18n/messages.ts": DESCRIPTORS, ...files })) {
    const file = path.join(root, relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return root;
}
