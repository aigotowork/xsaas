import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../../../..", import.meta.url));
const legacySites = JSON.parse(readFileSync(new URL("./inline-style-debt.json", import.meta.url), "utf8"));
const styleProps = new Set(["style", "styles", "contentStyle", "bodyStyle", "headerStyle", "footerStyle"]);

export const noInlineStylesRule = {
  meta: {
    type: "problem",
    docs: { description: "Use semantic classes and token definitions instead of authored inline styles." },
    schema: [],
  },
  create(context) {
    const filename = relative(projectRoot, context.filename ?? context.getFilename()).replaceAll("\\", "/");
    if (!/^(?:src\/|packages\/[^/]+\/src\/|apps\/[^/]+\/[^/]+\/src\/)/.test(filename)) {
      return {};
    }
    const remaining = new Map(Object.entries(legacySites[filename] ?? {}));
    function check(node) {
      const source = context.sourceCode.getText(node).replace(/\s+/g, " ");
      const allowance = remaining.get(source) ?? 0;
      if (allowance > 0) {
        remaining.set(source, allowance - 1);
        return;
      }
      context.report({ node, message: "Use a semantic class with design tokens instead of inline styles. Runtime data adapters need a narrow, explained suppression; existing migration debt does not permit new sites." });
    }
    return {
      JSXAttribute(node) {
        if (styleProps.has(node.name?.name)) {
          check(node);
        }
      },
      JSXElement(node) {
        if (node.openingElement.name?.type === "JSXIdentifier" && node.openingElement.name.name === "style") {
          check(node);
        }
      },
    };
  },
};
