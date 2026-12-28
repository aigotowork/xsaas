/** @aiPurpose Compile trusted MDX into ESM and derive honest machine representations from the same AST. */
import { compile } from "@mdx-js/mdx";
import type { Root, RootContent } from "mdast";
import type { Root as HtmlRoot, Element } from "hast";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkStringify from "remark-stringify";
import { unified } from "unified";
import type { FileContentFrontmatter } from "@xsaas/saas-server/modules/content/schemas/frontmatter.ts";
import { FILE_CONTENT_LIMITS as limits } from "@xsaas/saas-server/modules/content/schemas/limits.ts";
import type { ContentHeading } from "@xsaas/saas-server/modules/content/contracts.ts";
import { nextHeadingId } from "@xsaas/saas-server/modules/content/mdx/index.ts";
import { highlightCode } from "@xsaas/ui/editor/highlight-code.ts";
import { contentModuleImports } from "./imports.ts";

interface AnalyzedContent {
  code: string;
  headings: ContentHeading[];
  markdown: string | null;
  searchText: string;
  contentPresence: "present" | "empty" | "unknown";
}

/** @aiPurpose Produce body, TOC and text together. @aiUsage Run only during build; unknown JSX requires explicit discovery policy. */
export async function analyzeContent({ source, file, frontmatter, allowedImports, resolveLink, validateImage }: {
  source: string;
  file: string;
  frontmatter: FileContentFrontmatter;
  allowedImports: readonly string[];
  resolveLink: (url: string) => string;
  validateImage: (url: string) => void;
}): Promise<AnalyzedContent> {
  const imports = contentModuleImports({ allowedImports });
  const headings: ContentHeading[] = [];
  const usedIds = new Map<string, number>();
  let incomplete = false;
  let markdown: string | null = null;
  let bodyText = "";
  let headingCount = 0;
  let hasVisibleStructure = false;
  const imageReferences = new Set<string>();

  function inspect(node: RootContent | Root): void {
    if (["image", "imageReference", "thematicBreak"].includes(node.type)) {
      hasVisibleStructure = true;
    }
    if (node.type.startsWith("mdx")) {
      rejectRuntimeCompilation({ value: node, fail: () => fail({ code: "dynamic-code-not-allowed", node }) });
    }
    if (node.type === "mdxjsEsm") {
      inspectImports(node);
    }
    if (node.type === "heading") {
      inspectHeading(node);
    }
    if (node.type === "mdxFlowExpression" || node.type === "mdxTextExpression") {
      incomplete = true;
    }
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      if (!isStaticCallout(node)) {
        incomplete = true;
      }
    }
    inspectLinks(node);
    if ("children" in node) {
      for (const child of node.children) {
        inspect(child);
      }
    }
  }

  function inspectImports(node: Extract<RootContent, { type: "mdxjsEsm" }>): void {
    for (const statement of node.data?.estree?.body ?? []) {
      if (statement.type !== "ImportDeclaration" || typeof statement.source.value !== "string" || !imports.authorImports.includes(statement.source.value) || statement.specifiers.some((specifier) => specifier.local.name === "Callout")) {
        fail({ code: "import-not-allowed", node });
      }
    }
  }

  function inspectHeading(node: Extract<RootContent, { type: "heading" }>): void {
    headingCount++;
    if (node.depth === 1 || headingCount > limits.headings) {
      fail({ code: "heading-limit", node });
    }
    if (containsDynamic(node)) {
      incomplete = true;
    } else {
      const text = plainText(node).trim();
      if (text) {
        const id = nextHeadingId({ usedIds, text });
        node.data = { ...node.data, hProperties: { ...node.data?.hProperties, id } };
        headings.push({ id, level: node.depth, text });
      }
    }
  }

  function inspectLinks(node: RootContent | Root): void {
    if (node.type === "link" || node.type === "definition") {
      node.url = resolveLink(node.url);
      if (node.type === "definition" && imageReferences.has(node.identifier.toLowerCase())) {
        validateImage(node.url);
      }
    }
    if (node.type === "image") {
      validateImage(node.url);
    }
  }

  function fail({ code, node }: { code: string; node: RootContent | Root }): never {
    throw new Error(`content.${code} ${file}:${node.position?.start.line ?? 1}:${node.position?.start.column ?? 1}`);
  }

  const result = await compile({ value: source, path: file }, {
    outputFormat: "program",
    jsxImportSource: imports.jsxImportSource,
    remarkPlugins: [remarkGfm, remarkFrontmatter, () => (tree: Root) => {
      collectImageReferences({ node: tree, references: imageReferences });
      inspect(tree);
      if (incomplete && (frontmatter.discovery.markdown === "complete" || frontmatter.discovery.search === "body")) {
        fail({ code: "text-adapter-required", node: tree });
      }
      const projected: Root = { type: "root", children: project(tree.children) };
      bodyText = plainText(projected).replace(/\s+/g, " ").trim();
      if (frontmatter.discovery.markdown === "complete") {
        markdown = unified().use(remarkGfm).use(remarkStringify).stringify(projected);
      }
      tree.children = tree.children.filter((node) => node.type !== "yaml");
    }],
    rehypePlugins: [() => (tree: HtmlRoot) => highlightTree(tree)],
  });
  const searchText = frontmatter.discovery.search === "disabled" ? "" :
    [frontmatter.title, frontmatter.description, ...(frontmatter.discovery.search === "body" ? [bodyText] : [])].join("\n");
  return { code: String(result), headings, markdown, searchText, contentPresence: incomplete ? "unknown" : bodyText || hasVisibleStructure ? "present" : "empty" };
}

function rejectRuntimeCompilation({ value, fail }: { value: unknown; fail: () => never }): void {
  if (!value || typeof value !== "object") {
    return;
  }
  if ("type" in value && value.type === "ImportExpression") {
    fail();
  }
  if ("type" in value && (value.type === "CallExpression" || value.type === "NewExpression") && "callee" in value) {
    const callee = value.callee;
    if (callee && typeof callee === "object" && "name" in callee && (callee.name === "eval" || callee.name === "Function")) {
      fail();
    }
  }
  for (const child of Object.values(value)) {
    rejectRuntimeCompilation({ value: child, fail });
  }
}

function collectImageReferences({ node, references }: { node: Root | RootContent; references: Set<string> }): void {
  if (node.type === "imageReference") {
    references.add(node.identifier.toLowerCase());
  }
  if ("children" in node) {
    for (const child of node.children) {
      collectImageReferences({ node: child, references });
    }
  }
}

function containsDynamic(node: RootContent): boolean {
  return node.type.startsWith("mdx") || ("children" in node && node.children.some(containsDynamic));
}

function plainText(node: RootContent | Root): string {
  if (node.type === "html" || node.type === "yaml" || node.type.startsWith("mdx")) {
    return "";
  }
  if (node.type === "image") {
    return node.alt ?? "";
  }
  if ("value" in node && typeof node.value === "string") {
    return node.value;
  }
  return "children" in node ? node.children.map(plainText).join(node.type === "paragraph" || node.type === "heading" ? "" : " ") : "";
}

function project(nodes: readonly RootContent[]): RootContent[] {
  const output: RootContent[] = [];
  for (const node of nodes) {
    if (node.type === "yaml" || node.type === "mdxjsEsm" || node.type === "mdxFlowExpression" || node.type === "mdxTextExpression") {
      continue;
    }
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      if (isStaticCallout(node)) {
        output.push({ type: "blockquote", children: project(node.children) as Extract<RootContent, { type: "blockquote" }>["children"] });
      }
      continue;
    }
    const copied = structuredClone(node);
    if ("children" in copied) {
      // The projection preserves all ordinary Markdown node families and only replaces flow JSX.
      copied.children = project(copied.children) as typeof copied.children;
    }
    if (copied.type === "heading" && copied.data?.hProperties?.id) {
      output.push({ type: "html", value: `<a id="${String(copied.data.hProperties.id)}"></a>` });
    }
    output.push(copied);
  }
  return output;
}

function isStaticCallout(node: RootContent): node is Extract<RootContent, { type: "mdxJsxFlowElement" }> {
  return node.type === "mdxJsxFlowElement" && node.name === "Callout" && node.attributes.length === 0;
}

function highlightTree(node: HtmlRoot | Element): void {
  for (const child of node.children) {
    if (child.type !== "element") {
      continue;
    }
    if (node.type === "element" && node.tagName === "pre" && child.tagName === "code") {
      const classes = Array.isArray(child.properties.className) ? child.properties.className.map(String) : [];
      const language = classes.find((value) => value.startsWith("language-"))?.slice("language-".length);
      const code = child.children.filter((value) => value.type === "text").map((value) => value.value).join("");
      child.children = highlightCode({ code, language }).filter((token) => token.type === "element" || token.type === "text");
    } else {
      highlightTree(child);
    }
  }
}
