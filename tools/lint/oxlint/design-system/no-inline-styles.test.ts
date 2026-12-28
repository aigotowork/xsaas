import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { noInlineStylesRule } from "./no-inline-styles.js";
import debt from "./inline-style-debt.json";

describe("authored inline style gate", () => {
  it.each(["style", "styles", "contentStyle", "headerStyle", "bodyStyle", "footerStyle"])("rejects a new %s prop, including a variable expression", (name) => {
    const probe = visitor({ filename: "src/new-component.tsx" });
    probe.rule.JSXAttribute?.(attribute(name));
    expect(probe.reports).toHaveLength(1);
  });

  it("accepts semantic class props and ignores non-browser tooling", () => {
    const browser = visitor({ filename: "src/new-component.tsx" });
    browser.rule.JSXAttribute?.(attribute("className"));
    expect(browser.reports).toEqual([]);
    expect(visitor({ filename: "scripts/probe.tsx" }).rule).toEqual({});
  });

  it("rejects embedded style elements", () => {
    const probe = visitor({ filename: "src/new-component.tsx" });
    probe.rule.JSXElement?.({ openingElement: { name: { type: "JSXIdentifier", name: "style" } } });
    expect(probe.reports).toHaveLength(1);
  });

  it("does not allow debt to grow, change value or move to another file", () => {
    const [filename, sites] = Object.entries(debt)[0];
    const [source, allowance] = Object.entries(sites)[0];
    const existing = visitor({ filename, source });
    for (let index = 0; index < allowance; index += 1) {
      existing.rule.JSXAttribute?.(attribute("style"));
    }
    expect(existing.reports).toEqual([]);
    existing.rule.JSXAttribute?.(attribute("style"));
    expect(existing.reports).toHaveLength(1);
    const edited = visitor({ filename, source: `${source} changed` });
    edited.rule.JSXAttribute?.(attribute("style"));
    expect(edited.reports).toHaveLength(1);
    const moved = visitor({ filename: "src/new-component.tsx", source });
    moved.rule.JSXAttribute?.(attribute("style"));
    expect(moved.reports).toHaveLength(1);
  });
});

function attribute(name: string) {
  return { name: { name } };
}

function visitor({ filename, source = "style={value}" }: { filename: string; source?: string }) {
  const reports: unknown[] = [];
  const rule = noInlineStylesRule.create({
    filename: fileURLToPath(new URL(`../../../../${filename}`, import.meta.url)),
    sourceCode: { getText: () => source },
    report: (problem: unknown) => reports.push(problem),
  });
  return { rule, reports };
}
