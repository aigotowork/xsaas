import { spawn } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { documentedRuleRoutes } from "./rule-documentation.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url));
// Slash-form diagnostics end at a formatter delimiter; timing rows continue with numeric columns.
const ruleCode = /\b([a-z][\w-]*)\(([a-z][\w-]*)\)|\b((?:project|anti-slop|design-system)\/[a-z][\w-]*)\b(?=[ \t]*(?:["'\]):]|\r?\n))/g;
const usage = "Usage: node tools/lint/governance/diagnostics.mjs <oxlint|stylelint> [native arguments...]\nGuidance: docs/engineering-governance/rules.md#诊断到修复\n";

/** Stream native output unchanged; append project guidance to stderr once per reported rule.
 * @param {{ tool: string, command: string, args: string[], routes: ReturnType<typeof documentedRuleRoutes>, stdout?: import("node:stream").Writable, stderr?: import("node:stream").Writable }} options
 */
export async function runDiagnosticCommand({ tool, command, args, routes, stdout = process.stdout, stderr = process.stderr }) {
  const child = spawn(command, args, { stdio: ["inherit", "pipe", "pipe"] });
  const found = new Set();
  const onInterrupt = () => child.kill("SIGINT");
  const onTerminate = () => child.kill("SIGTERM");
  process.on("SIGINT", onInterrupt);
  process.on("SIGTERM", onTerminate);

  for (const [source, destination] of [[child.stdout, stdout], [child.stderr, stderr]]) {
    let tail = "";
    source.on("data", (chunk) => {
      const text = tail + chunk.toString("utf8");
      for (const name of reportedRuleNames({ tool, text })) {
        found.add(name);
      }
      // A native code can cross stream chunks; keep bounded lookbehind, not the full report.
      tail = text.slice(-256);
    });
    source.on("end", () => {
      for (const name of reportedRuleNames({ tool, text: tail + "\n" })) {
        found.add(name);
      }
    });
    source.pipe(destination, { end: false });
  }

  try {
    const outcome = await new Promise((resolve) => {
      child.once("error", (error) => {
        stderr.write("Unable to start lint command: " + error.message + "\n");
        resolve({ code: 127, signal: null });
      });
      child.once("close", (code, signal) => resolve({ code, signal }));
    });
    for (const name of [...found].sort()) {
      const route = routes.get(name) ?? nativeRuleRoute({ tool, name });
      if (route) {
        stderr.write("\n[guidance] " + name + " — " + route.principle + "\n修复：" + route.fix + "\n" + route.path + "\n");
      }
    }
    return outcome;
  } finally {
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
  }
}

function reportedRuleNames({ tool, text }) {
  const plain = stripVTControlCharacters(text);
  return tool === "stylelint"
    ? [
        ...[...plain.matchAll(/(?:^|\s)([a-z][\w/-]*)\s*$/gm)].map((match) => match[1]),
        ...[...plain.matchAll(/"rule"\s*:\s*"([a-z][\w/-]*)"/g)].map((match) => match[1]),
      ]
    : [...plain.matchAll(ruleCode)].map((match) => match[3] ?? match[1] + "/" + match[2]);
}

function nativeRuleRoute({ tool, name }) {
  if (/^(?:project|anti-slop|design-system|governance)\/[a-z][\w-]*$/.test(name)) {
    return {
      principle: "This project rule has no owning design guidance; a diagnostic alone is insufficient to justify a repair.",
      fix: "Document its rationale, scope, limits, repair and verification before changing code to satisfy it; do not suppress the finding.",
      path: "docs/engineering-governance/rules.md#governancerule-documentation",
    };
  }
  if (tool === "stylelint" && !name.includes("/")) {
    return {
      principle: "Use the configured Stylelint rule to enforce its native style constraint.",
      fix: "Read the official rule behavior, correct the reported declaration, and confirm the configured exception boundary.",
      path: "https://stylelint.io/user-guide/rules/" + name + "/; stylelint.config.mjs; docs/engineering-governance/code-quality.md#代码质量与既有规则",
    };
  }
  if (tool === "oxlint" && /^[a-z][\w-]*\/[a-z][\w-]*$/.test(name)
    && !/^(?:project|anti-slop|design-system|governance)\//.test(name)) {
    return {
      principle: "Apply the native rule's constraint in the configured scope and judge the code against its actual contract.",
      fix: "Use the official rule behavior and the local code-quality guidance; preserve domain semantics and narrow justified exceptions.",
      path: "https://oxc.rs/docs/guide/usage/linter/rules/" + name + ".html; .oxlintrc.json; docs/engineering-governance/code-quality.md#代码质量与既有规则",
    };
  }
  return undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tool, ...args] = process.argv.slice(2);
  if (tool === "--help" || tool === "-h") {
    process.stdout.write(usage);
  } else if (!["oxlint", "stylelint"].includes(tool)) {
    process.stderr.write(usage);
    process.exitCode = 2;
  } else {
    const documents = globSync("docs/engineering-governance/**/*.md", { cwd: root }).sort().map((filename) => ({
      path: filename, content: readFileSync(path.join(root, filename), "utf8"),
    }));
    const outcome = await runDiagnosticCommand({ tool, command: path.join(root, "node_modules/.bin", tool), args, routes: documentedRuleRoutes(documents) });
    if (outcome.signal) {
      process.kill(process.pid, outcome.signal);
    } else {
      process.exitCode = outcome.code;
    }
  }
}
