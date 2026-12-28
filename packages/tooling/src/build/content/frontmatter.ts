/** @aiPurpose Parse strict YAML frontmatter with actionable repository diagnostics. */
import { createProcessor } from "@mdx-js/mdx";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import { isAlias, isMap, isScalar, LineCounter, parseDocument, visit } from "yaml";
import { fileContentFrontmatterSchema } from "@xsaas/saas-server/modules/content/schemas/frontmatter.ts";
import { FILE_CONTENT_LIMITS as limits } from "@xsaas/saas-server/modules/content/schemas/limits.ts";

/** @aiPurpose Validate file metadata. @aiUsage Only build-time callers pass decoded UTF-8 source. */
export function readFrontmatter({ source, file }: { source: string; file: string }) {
  if (Buffer.byteLength(source) > limits.sourceBytes) {
    throw new Error(`content.source-limit ${file}:1:1`);
  }
  const processor = createProcessor({ remarkPlugins: [remarkGfm, remarkFrontmatter] });
  const tree = processor.parse({ value: source, path: file });
  const first = tree.children[0];
  if (first?.type !== "yaml" || first.position?.start.line !== 1) {
    throw new Error(`content.frontmatter-required ${file}:1:1`);
  }
  if (Buffer.byteLength(first.value) > limits.frontmatterBytes) {
    throw new Error(`content.frontmatter-limit ${file}:2:1`);
  }
  const lineCounter = new LineCounter();
  const doc = parseDocument(first.value, { uniqueKeys: true, strict: true, schema: "core", lineCounter });
  if (doc.errors.length || doc.warnings.length) {
    const issue = doc.errors[0] ?? doc.warnings[0];
    const at = lineCounter.linePos(issue.pos[0]);
    throw new Error(`content.invalid-yaml ${file}:${at.line + 1}:${at.col} ${issue.code}`);
  }
  visit(doc, (_key, node) => {
    if (isAlias(node) || (node && typeof node === "object" && (("tag" in node && node.tag) || ("anchor" in node && node.anchor)))) {
      throw new Error(`content.yaml-reference-or-tag ${file}:2:1`);
    }
    if (isMap(node) && node.items.some((pair) => !isScalar(pair.key) || typeof pair.key.value !== "string")) {
      throw new Error(`content.yaml-key ${file}:2:1`);
    }
  });
  const parsed = fileContentFrontmatterSchema.safeParse(doc.toJS({ maxAliasCount: 0 }));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const keys = issue.path?.map((item) => String(item)) ?? [];
    const node = doc.getIn(keys, true);
    const offset = node && typeof node === "object" && "range" in node && Array.isArray(node.range) ? Number(node.range[0]) : 0;
    const at = lineCounter.linePos(offset);
    throw new Error(`content.invalid-frontmatter ${file}:${at.line + 1}:${at.col} ${keys.join(".")} ${issue.message}`);
  }
  return parsed.data;
}
