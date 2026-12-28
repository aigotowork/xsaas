import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { affectedDirectories, inspectStructure, readStructureFiles, STRUCTURE_RULES } from "../../../tools/lint/governance/structure.mjs";
import { changedFiles } from "../changes.mjs";

const HELP = `Usage: pnpm run check:structure [--base REF] [--json] [--strict]

Report all maintained directory/README findings. New directories require README;
existing README cannot be removed. New README must fit size/link/location rules.
Source budgets, README size and fragmentation are review warnings. --strict gates all README findings.

--base REF   Compare directory inventory with REF (STRUCTURE_BASE_REF or HEAD).
--json       Write the full report as JSON to stdout.
--root PATH  Inspect another Git working tree (default: this repository).
--changed    Check changed directories and parents; retain sibling files and complete link destinations.
--file PATH  Explicit changed file, repeatable; includes deleted paths. Implies scoped checking.
--help       Show this help. No files are changed.

Exit 0: no gated findings; 1: policy errors; 2: invalid arguments/Git/read failure.
See docs/engineering-governance/structure.md for scope and metric definitions.
`;

try {
  const { values: options } = parseArgs({ options: {
    root: { type: "string", default: fileURLToPath(new URL("../../..", import.meta.url)) },
    base: { type: "string", default: process.env.STRUCTURE_BASE_REF || "HEAD" },
    json: { type: "boolean", default: false },
    strict: { type: "boolean", default: false },
    changed: { type: "boolean", default: false },
    file: { type: "string", multiple: true, default: [] },
    help: { type: "boolean", default: false },
  } });
  options.root = resolve(options.root);
  if (options.help) {
    process.stdout.write(HELP);
  } else {
    const git = (args) => execFileSync("git", ["-C", options.root, ...args], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    const tree = git(["rev-parse", "--verify", "--end-of-options", `${options.base}^{tree}`]).trim();
    const basePaths = git(["ls-tree", "-r", "--name-only", "-z", tree]).split("\0").filter(Boolean);
    const paths = git(["ls-files", "--cached", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
    const scope = options.changed || options.file.length ? affectedDirectories(changedFiles({ root: options.root, base: options.base, files: options.file }).files.map((file) => file.path)) : undefined;
    const report = inspectStructure({ files: readStructureFiles({ root: options.root, paths, scope }), basePaths, strict: options.strict, scope });
    if (options.json) {
      process.stdout.write(JSON.stringify({ ...report, base: options.base }, null, 2) + "\n");
    } else {
      for (const diagnostic of report.diagnostics) {
        process.stdout.write(`${diagnostic.path}:${diagnostic.line ?? 1}: ${diagnostic.severity} [${diagnostic.rule}] ${diagnostic.message} Principle: ${diagnostic.principle} Suggested action: ${diagnostic.suggestion} Guidance: ${diagnostic.documentation}\n`);
      }
      process.stdout.write(`Structure: ${report.summary.directories} directories, ${report.summary.errors} errors, ${report.summary.warnings} warnings (base ${options.base}).\n`);
      const sourceBudget = STRUCTURE_RULES["governance/source-budget"];
      process.stdout.write(`File budget: ${sourceBudget.maxNonemptyLines} nonempty lines or ${sourceBudget.maxUnicodeCodePoints} Unicode code points; complexity: Oxlint complexity / Fallow health. See docs/engineering-governance/structure.md.\n`);
    }
    process.exitCode = report.summary.errors > 0 ? 1 : 0;
  }
} catch (error) {
  process.stderr.write(`Structure check failed: ${error.message}\n`);
  process.exitCode = 2;
}

