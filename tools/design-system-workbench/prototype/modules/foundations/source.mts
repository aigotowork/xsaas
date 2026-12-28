/** @aiPurpose Read the finite canonical CSS sources at build time without shipping a stylesheet parser. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import scss from "postcss-scss";
import valueParser from "postcss-value-parser";
import type { FoundationSource } from "./source-contract";

const root = new URL("../../../../../packages/ui/src/", import.meta.url);
const paths = {
  foundation: "tokens/foundations.tokens.css",
  semantic: "tokens/semantic.tokens.css",
  default: "themes/default.theme.css",
  ocean: "themes/ocean.theme.css",
  adapter: "adapters/tailwind/theme.css",
  breakpoints: "tokens/_breakpoints.tokens.scss",
};

export function readFoundationSource(): FoundationSource {
  const sources = Object.fromEntries(Object.entries(paths).map(([key, path]) => [key, readFileSync(new URL(path, root), "utf8")]));
  const blocks = Object.fromEntries(Object.entries(sources).map(([key, source]) => [key, scss.parse(source)]));
  const foundation = declarations({ root: blocks.foundation, selector: ":root" });
  const semantic = declarations({ root: blocks.semantic, selector: ":root" });
  const adapter = declarations({ root: blocks.adapter, selector: "theme" });
  const defaultLight = declarations({ root: blocks.default, selector: ":root" });
  const defaultDark = declarations({ root: blocks.default, selector: ".dark" });
  const oceanLight = declarations({ root: blocks.ocean, selector: '[data-design-theme="ocean"]' });
  const oceanDark = declarations({ root: blocks.ocean, selector: '[data-design-theme="ocean"].dark' });
  const shared = { ...foundation, ...semantic, ...adapter };
  const definitions = {
    default: {
      light: { ...shared, ...defaultLight },
      dark: { ...shared, ...defaultLight, ...defaultDark },
    },
    ocean: {
      light: { ...shared, ...oceanLight },
      dark: { ...shared, ...oceanLight, ...oceanDark },
    },
  };
  const names = Object.keys(definitions.default.light).sort();
  for (const [style, byMode] of Object.entries(definitions)) {
    for (const [mode, values] of Object.entries(byMode)) {
      if (JSON.stringify(Object.keys(values).sort()) !== JSON.stringify(names)) {
        throw new Error(`${style}/${mode} does not define the same public token set`);
      }
    }
  }
  const tokens: FoundationSource["tokens"] = Object.keys(definitions.default.light).map((name) => {
    const sourceKey = name in foundation ? "foundation" : name in semantic ? "semantic" : name in adapter ? "adapter" : "default";
    const value = definitions.default.light[name];
    const references: string[] = [];
    valueParser(value).walk((node) => {
      if (node.type === "function" && node.value === "var") {
        const reference = node.nodes[0];
        if (reference?.type === "word") {
          references.push(reference.value);
        }
      }
    });
    return { name, layer: sourceKey === "default" ? "theme" : sourceKey, source: `packages/ui/src/${paths[sourceKey]}`, references: [...new Set(references)], derived: references.length > 0, values: { default: { light: value, dark: definitions.default.dark[name] }, ocean: { light: definitions.ocean.light[name], dark: definitions.ocean.dark[name] } } };
  });
  const buildTimeTokens: { name: string; value: string; source: string }[] = [];
  blocks.breakpoints.walkDecls((decl) => {
    if (decl.prop.startsWith("$")) {
      buildTimeTokens.push({ name: decl.prop, value: decl.value, source: `packages/ui/src/${paths.breakpoints}` });
    }
  });
  return { tokens, buildTimeTokens, fingerprint: createHash("sha256").update(JSON.stringify(sources)).digest("hex") };
}

function declarations({ root, selector }: { root: ReturnType<typeof scss.parse>; selector: string }): Record<string, string> {
  const values: Record<string, string> = {};
  root.each((node) => {
    const matches = node.type === "rule" ? node.selector.split(",").some((part) => part.trim() === selector) : node.type === "atrule" && node.name === selector && node.params === "inline";
    if (matches && "nodes" in node && node.nodes) {
      for (const child of node.nodes) {
        if (child.type === "decl" && child.prop.startsWith("--")) {
          values[child.prop] = child.value.replace(/\s+/g, " ");
        }
      }
    }
  });
  return values;
}
