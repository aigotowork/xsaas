/** @aiPurpose Verify enabled custom rules cannot silently lose their rationale or coverage documentation. */
import { describe, expect, test } from "vitest";
import { checkRuleDocumentation, configuredGovernanceRules, documentedRuleRoutes, parseGovernanceLintConfig } from "./rule-documentation.mjs";

const fields = ["原因", "原理", "覆盖", "限制", "修复", "例外", "验证", "移除"];

describe("governance rule documentation", () => {
  test("discovers custom rules in overrides and styles without a hand-maintained list", () => {
    const lintConfig = parseGovernanceLintConfig('{ // keep https://example.test/a intact\n "rules": {"project/one": "error", "anti-slop/two": ["warn", {}], "react/jsx-key": "error", "project/disabled": "off"}, "overrides": [{"rules": {"project/three": 2}}], }');
    expect(configuredGovernanceRules({ lintConfig, styleConfig: { rules: { "design-system/four": true, "design-system/off": null }, overrides: [{ rules: { "design-system/five": [true, {}] } }] } }))
      .toEqual(["anti-slop/two", "design-system/five", "design-system/four", "project/one", "project/three"]);
  });

  test("discovers the three maintained native Oxlint guidance routes from configuration", () => {
    const lintConfig = parseGovernanceLintConfig('{"rules":{"complexity":["error",{"max":30}],"max-lines":"warn","curly":["error","all"],"eqeqeq":"error"}}');
    expect(configuredGovernanceRules({ lintConfig, styleConfig: { rules: {} } }))
      .toEqual(["eslint/complexity", "eslint/curly", "eslint/max-lines"]);
    expect(checkRuleDocumentation({ ruleNames: ["eslint/complexity", "governance/rule-documentation"], documents: [{ path: "code-quality.md", content: ruleSection("eslint/complexity") + "\n" + ruleSection("governance/rule-documentation") }] })).toEqual([]);
  });

  test("routes each diagnostic to its owning document and principle/fix", () => {
    const routes = documentedRuleRoutes([{ path: "rules.md", content: ruleSection("project/example") }]);
    expect(routes.get("project/example")).toEqual({
      path: "rules.md#projectexample",
      principle: "documented 原因",
      fix: "documented 修复",
    });
  });

  test("rejects ambiguous route ownership", () => {
    const content = ruleSection("project/example");
    expect(() => documentedRuleRoutes([{ path: "one.md", content }, { path: "two.md", content }]))
      .toThrow("Duplicate rule guidance: project/example");
  });

  test.each(['{"rules":', "[]", "null"])("rejects invalid configuration: %s", (source) => {
    expect(() => parseGovernanceLintConfig(source)).toThrow("Invalid lint configuration");
  });

  test("accepts a documented rule and the checker itself", () => {
    expect(checkRuleDocumentation({ ruleNames: ["project/example"], documents: [{ path: "rules.md", content: ruleSection("project/example") + "\n" + ruleSection("governance/rule-documentation") }] })).toEqual([]);
  });

  test("rejects a newly enabled rule without documentation", () => {
    expect(checkRuleDocumentation({ ruleNames: ["project/new"], documents: [{ path: "rules.md", content: ruleSection("governance/rule-documentation") }] }))
      .toEqual([expect.stringContaining("project/new: missing documentation")]);
  });

  test.each(fields)("rejects an empty %s field", (field) => {
    const content = ruleSection("project/example").replace("- " + field + "：documented " + field, "- " + field + "：") + "\n" + ruleSection("governance/rule-documentation");
    expect(checkRuleDocumentation({ ruleNames: ["project/example"], documents: [{ path: "rules.md", content }] }))
      .toEqual([expect.stringContaining("'- " + field + "：'")]);
  });

  test("rejects duplicate ownership and duplicate fields", () => {
    const content = ruleSection("project/example") + "\n- 原因：duplicate\n" + ruleSection("project/example") + "\n" + ruleSection("governance/rule-documentation");
    expect(checkRuleDocumentation({ ruleNames: ["project/example"], documents: [{ path: "rules.md", content }] }))
      .toEqual([expect.stringContaining("duplicate rule documentation"), expect.stringContaining("原因")]);
  });

  test("ignores documentation examples inside code fences", () => {
    const content = "~~~markdown\n" + ruleSection("project/example") + "\n~~~\n" + ruleSection("governance/rule-documentation");
    expect(checkRuleDocumentation({ ruleNames: ["project/example"], documents: [{ path: "rules.md", content }] }))
      .toEqual([expect.stringContaining("project/example: missing documentation")]);
  });

  test("refuses empty discovery", () => {
    expect(checkRuleDocumentation({ ruleNames: [], documents: [] })).toEqual(expect.arrayContaining([expect.stringContaining("vacuous")]));
  });
});

function ruleSection(name: string) {
  return "## " + name + "\n" + fields.map((field) => "- " + field + "：documented " + field).join("\n");
}
