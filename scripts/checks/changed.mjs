import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { affectedDirectories } from "../../tools/lint/governance/structure.mjs";
import { parseGovernanceLintConfig } from "../../tools/lint/governance/rule-documentation.mjs";
import { changedFiles } from "./changes.mjs";
import { checkStage, runStages } from "./stages.mjs";
import { isNativeUnitTest } from "./application.mjs";

const CODE = /\.[cm]?[jt]sx?$/;
const STYLE = /\.(?:css|scss)$/;
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const HELP = `Usage: pnpm check:changed [--file PATH ...] [--base REF] [--typed] [--related] [--plan]
Default: staged + unstaged + untracked changes against HEAD, including deleted and renamed paths.
--file PATH  Select an agent-owned file; repeat to avoid unrelated changes in a shared workspace.
--base REF   Compare with a commit or branch, for example origin/main.
--typed      Add type-aware lint on selected files; this still loads project type information.
--related    Trace reverse dependencies with native Vitest related; default runs colocated tests directly.
--plan       Print the exact plan as JSON without running checks.
Local checks do not replace full lint/typecheck/tests or integration CI. No build is run.
`;

/** Scope native tools by changed paths without inventing a second dependency resolver. */
export function planChangedChecks({ root, changes, typed = false, related = false }) {
  const paths = changes.files.map((file) => file.path);
  const existing = changes.files.filter((file) => file.exists).map((file) => file.path);
  const code = existing.filter((file) => CODE.test(file));
  const styles = existing.filter((file) => STYLE.test(file) && /^(?:apps\/|packages\/|src\/|scripts\/setup\/ui\/frontend\/)/.test(file));
  const stages = [];
  if (paths.some((file) => /^(?:packages\/i18n\/|apps\/[^/]+\/(?:messages|generated\/i18n|config\/i18n)\/)/.test(file) || /^packages\/tooling\/src\/i18n\//.test(file))) {
    stages.push(checkStage({ name: "i18n:check" }));
  }
  if (paths.some((file) => /^(?:README\.md|START-HERE\.md|AGENTS\.md|docs\/|scripts\/checks\/docs\/)/.test(file))) {
    stages.push(checkStage({ name: "docs:check" }));
  }
  if (affectedDirectories(paths).size) {
    stages.push(checkStage({ name: "check:structure", args: ["--base", changes.base, ...paths.flatMap((file) => ["--file", file])] }));
  }
  if (code.length) {
    // Oxlint extends inherits rules but not ignorePatterns; keep exclusions owned by the root config.
    const config = parseGovernanceLintConfig(readFileSync(path.join(root, ".oxlintrc.json"), "utf8"));
    stages.push(checkStage({ name: "oxlint", args: [
      "--config", ".oxlintrc.local.json", ...(typed ? ["--type-aware"] : []), "--threads", "2", "--no-error-on-unmatched-pattern",
      ...(config.ignorePatterns ?? []).flatMap((pattern) => ["--ignore-pattern", pattern]), ...code.map((file) => "./" + file),
    ] }));
  }
  if (styles.length) {
    stages.push(checkStage({ name: "lint:styles", args: styles.map((file) => "./" + file) }));
  }
  if (paths.some((file) => /^(?:packages\/ui\/src\/|src\/design-system\/)/.test(file) || /^tools\/design-system\/components\//.test(file) || /^(?:apps\/[^/]+\/host\/src\/app\/.*|packages\/saas-admin\/src\/features\/.*)cms\/.*editor\//.test(file))) {
    stages.push(checkStage({ name: "design-system:guides:check" }));
  }
  if (paths.some((file) => /^tools\/lint\/|^scripts\/checks\/governance\/|^docs\/engineering-governance\/|^(?:\.oxlintrc(?:\.local)?\.json|stylelint\.config\.mjs)$/.test(file))) {
    stages.push(checkStage({ name: "check:governance" }));
  }
  stages.push(...planUnitStages({ root, paths, existing, related }));
  return {
    level: typed ? "local-typed" : "local", base: changes.base, selection: changes.selection, files: changes.files, stages,
    testScope: related ? "reverse-dependencies" : "colocated",
    deferred: [...(related ? [] : ["reverse-dependent unit tests"]), "project-wide unused exports", "full typecheck", "full unit/integration/E2E", "production build", "Fallow audit"],
    integrationReasons: integrationReasons(changes.files),
  };
}

function planUnitStages({ root, paths, existing, related }) {
  const inputs = new Set(paths.filter((file) => CODE.test(file)));
  const tests = new Set(existing.filter((file) => /\.test\.[cm]?[jt]sx?$/.test(file)));
  for (const file of inputs) {
    if (/\.test\.[cm]?[jt]sx?$/.test(file)) {
      continue;
    }
    const stem = file.replace(CODE, "");
    for (const extension of [".test.ts", ".test.tsx", ".test.mjs"]) {
      const test = stem + extension;
      if (existsSync(path.join(root, test))) {
        tests.add(test);
      }
    }
  }
  const native = [...tests].filter(isNativeUnitTest);
  const selectedTests = [...(related ? new Set([...inputs, ...tests]) : tests)].filter((file) => !isNativeUnitTest(file));
  const stages = [];
  if (selectedTests.length) {
    stages.push(checkStage({ name: related ? "unit:related" : "unit:targeted", args: selectedTests.map((file) => "./" + file) }));
  }
  if (native.length) {
    stages.push(checkStage({ name: "unit:native", args: native.map((file) => "./" + file) }));
  }
  return stages;
}

function integrationReasons(files) {
  const reasons = [];
  if (files.some((file) => !file.exists)) {
    reasons.push("Deleted or renamed files need full reverse-dependency and link validation.");
  }
  if (files.some(({ path: file }) => /^(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|tsconfig.*\.json|.*\.config\.[cm]?[jt]s|\.oxlintrc(?:\.local)?\.json|tools\/lint\/|\.github\/|scripts\/checks\/)/.test(file))) {
    reasons.push("Dependency or check configuration changes can affect the whole workspace.");
  }
  if (files.some(({ path: file }) => /^(?:packages\/saas-server\/src\/(?:contracts|composition|modules)|packages\/i18n|apps\/[^/]+\/(?:db|server|config|host))\//.test(file))) {
    reasons.push("Shared contracts, schema, application assembly or runtime configuration need integration checks.");
  }
  return reasons;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values } = parseArgs({ options: {
      file: { type: "string", multiple: true, default: [] }, base: { type: "string", default: "HEAD" },
      typed: { type: "boolean", default: false }, related: { type: "boolean", default: false }, plan: { type: "boolean", default: false }, help: { type: "boolean", short: "h", default: false },
    } });
    if (values.help) {
      process.stdout.write(HELP);
    } else {
      const plan = planChangedChecks({ root: ROOT, changes: changedFiles({ root: ROOT, base: values.base, files: values.file }), typed: values.typed, related: values.related });
      if (values.plan) {
        process.stdout.write(JSON.stringify(plan, null, 2) + "\n");
      } else {
        process.stdout.write(`[check-changed] ${plan.level}: ${plan.files.length} files (${plan.selection}); ${plan.stages.length} stages. Full integration checks are deferred.\n`);
        process.stdout.write(`[check-changed] Unit scope: ${plan.testScope}; ${plan.stages.some((stage) => stage.name.startsWith("unit:")) ? "see selected stage inputs" : "no matching colocated tests; behavior is unverified"}.\n`);
        for (const reason of plan.integrationReasons) {
          process.stdout.write("[check-changed] Integration required: " + reason + "\n");
        }
        process.exitCode = await runStages({ gate: plan.level, stages: plan.stages });
      }
    }
  } catch (error) {
    process.stderr.write("Changed checks failed: " + error.message + "\n");
    process.exitCode = 2;
  }
}
