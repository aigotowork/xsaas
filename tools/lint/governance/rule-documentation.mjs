import { parse, printParseErrorCode } from "jsonc-parser";

const CUSTOM_RULE = /^(?:project|anti-slop|design-system)\//;
const RULE_HEADING = /^## ((?:project|anti-slop|design-system|governance|eslint)\/[a-z0-9-]+)\s*$/;
const PROJECT_NATIVE_RULES = new Set(["complexity", "max-lines", "curly"]);
const REQUIRED_FIELDS = ["原因", "原理", "覆盖", "限制", "修复", "例外", "验证", "移除"];

export function parseGovernanceLintConfig(source) {
  const errors = [];
  const config = parse(source, errors, { allowTrailingComma: true });
  if (errors.length > 0 || !config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("Invalid lint configuration: " + (errors.map((error) => printParseErrorCode(error.error)).join(", ") || "expected an object"));
  }
  return config;
}

export function configuredGovernanceRules({ lintConfig, styleConfig }) {
  const names = new Set();
  for (const config of [lintConfig, ...lintConfig.overrides ?? [], styleConfig, ...styleConfig.overrides ?? []]) {
    for (const [name, setting] of Object.entries(config.rules ?? {})) {
      const ruleName = configuredRuleName({ name, setting });
      if (ruleName) {
        names.add(ruleName);
      }
    }
  }
  return [...names].sort();
}

function configuredRuleName({ name, setting }) {
  const severity = Array.isArray(setting) ? setting[0] : setting;
  const nativeName = name.replace(/^eslint\//, "");
  if ((CUSTOM_RULE.test(name) || PROJECT_NATIVE_RULES.has(nativeName)) && !["off", 0, null, false].includes(severity)) {
    return PROJECT_NATIVE_RULES.has(nativeName) ? "eslint/" + nativeName : name;
  }
  return null;
}

export function documentedRuleRoutes(documents) {
  const routes = new Map();
  for (const document of documents) {
    for (const section of documentRuleSections(document)) {
      if (routes.has(section.name)) {
        throw new Error("Duplicate rule guidance: " + section.name);
      }
      routes.set(section.name, {
        path: document.path + "#" + section.name.replace("/", ""),
        principle: section.fields.get("原因")?.[0],
        fix: section.fields.get("修复")?.[0],
      });
    }
  }
  return routes;
}

export function checkRuleDocumentation({ ruleNames, documents }) {
  const diagnostics = [];
  if (ruleNames.length === 0) {
    diagnostics.push("No configured custom rules were discovered; refusing a vacuous documentation check.");
  }
  const sections = indexRuleSections({ documents, diagnostics });
  for (const name of [...new Set([...ruleNames, "governance/rule-documentation"])]) {
    const section = sections.get(name);
    if (!section) {
      diagnostics.push(name + ": missing documentation. Add a ## " + name + " section under docs/engineering-governance/.");
      continue;
    }
    checkSectionFields({ section, name, diagnostics });
  }
  return diagnostics;
}

function indexRuleSections({ documents, diagnostics }) {
  const sections = new Map();
  for (const document of documents) {
    for (const section of documentRuleSections(document)) {
      if (sections.has(section.name)) {
        diagnostics.push(document.path + ": duplicate rule documentation for " + section.name + ".");
      } else {
        sections.set(section.name, section);
      }
    }
  }
  return sections;
}

function checkSectionFields({ section, name, diagnostics }) {
  for (const field of REQUIRED_FIELDS) {
    const values = section.fields.get(field);
    if (values?.length !== 1 || !values[0]) {
      diagnostics.push(section.path + ": " + name + " needs exactly one nonempty '- " + field + "：' field.");
    }
  }
}

function documentRuleSections(document) {
  const sections = [];
  let section = null;
  for (const line of unfencedLines(document.content)) {
    if (/^#{1,2}\s/.test(line)) {
      const name = RULE_HEADING.exec(line)?.[1];
      section = name ? { name, path: document.path, fields: new Map() } : null;
      if (section) {
        sections.push(section);
      }
      continue;
    }
    const field = section && /^- ([^：]+)：\s*(.*)$/.exec(line);
    if (field && REQUIRED_FIELDS.includes(field[1])) {
      const previous = section.fields.get(field[1]) ?? [];
      section.fields.set(field[1], [...previous, field[2].trim()]);
    }
  }
  return sections;
}

function* unfencedLines(content) {
  let fence = null;
  for (const line of content.split(/\r?\n/)) {
    const marker = /^\s{0,3}(\x60{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker?.[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) {
        fence = null;
      }
      continue;
    }
    if (marker) {
      fence = marker;
      continue;
    }
    yield line;
  }
}
