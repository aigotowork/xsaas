import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import styleConfig from "../../../stylelint.config.mjs";
import { checkRuleDocumentation, configuredGovernanceRules, parseGovernanceLintConfig } from "../../../tools/lint/governance/rule-documentation.mjs";
import { STRUCTURE_RULES } from "../../../tools/lint/governance/structure.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const lintConfig = parseGovernanceLintConfig(readFileSync(path.join(root, ".oxlintrc.json"), "utf8"));
const ruleNames = [...configuredGovernanceRules({ lintConfig, styleConfig }), ...Object.keys(STRUCTURE_RULES)];
const documents = globSync("docs/engineering-governance/**/*.md", { cwd: root }).sort().map((filename) => ({
  path: filename, content: readFileSync(path.join(root, filename), "utf8"),
}));
const diagnostics = checkRuleDocumentation({ ruleNames, documents });
if (diagnostics.length > 0) {
  process.stderr.write(diagnostics.join("\n") + "\nSee docs/engineering-governance/rules.md for the rule documentation contract.\n");
  process.exitCode = 1;
} else {
  process.stdout.write("Governance documentation covers " + ruleNames.length + " configured custom rules and its own check.\n");
}
