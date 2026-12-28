const STYLE_PATHS = ["apps/*/{host,client,admin}/src/**/*.{css,scss}", "packages/*/src/**/*.{css,scss}", "packages/tooling/src/setup/ui/frontend/**/*.{css,scss}"];
export const ENGINEERING_PROJECT = "tsconfig.engineering.json";
const LINT_DIAGNOSTICS = "tools/lint/governance/diagnostics.mjs";
const REPOSITORY_STAGES = new Set(["docs:check", "check:structure", "oxlint", "lint:styles", "check:governance"]);

const COMMANDS = {
  "i18n:check": ["pnpm", "run", "i18n:check"],
  "i18n:generate": ["pnpm", "run", "i18n:generate"],
  "docs:check": ["pnpm", "run", "docs:check"],
  "check:structure": ["pnpm", "run", "check:structure"],
  oxlint: ["sh", "-c", `OXLINT_TSGOLINT_PATH="$(tsrslint-path)" node ${LINT_DIAGNOSTICS} oxlint "$@"`, "--"],
  "lint:styles": ["node", LINT_DIAGNOSTICS, "stylelint"],
  "design-system:guides:check": ["pnpm", "run", "design-system:guides:check"],
  "check:governance": ["pnpm", "run", "check:governance"],
  compiler: ["tsrs", "--build", "--noEmit"],
  "generate:actions": ["pnpm", "run", "generate:actions"],
  "swagger:prepare": ["pnpm", "run", "swagger:prepare"],
  "billing:catalog:check": ["pnpm", "run", "billing:catalog:check"],
  bundler: ["vinext", "build"],
  "unit:related": ["vitest", "related", "--run", "--config", "vitest.unit.config.ts", "--maxWorkers=1", "--passWithNoTests"],
  "unit:targeted": ["vitest", "run", "--config", "vitest.unit.config.ts", "--maxWorkers=1", "--passWithNoTests"],
  "unit:native": [process.execPath, "scripts/checks/unit.mjs", "--native"],
};
const APPLICATION_COMMANDS = {
  bundler: "bundle", "i18n:check": "i18n:check", "i18n:generate": "i18n:generate",
  "generate:actions": "generate:actions", "swagger:prepare": "swagger:prepare", "billing:catalog:check": "billing:catalog:check",
};
const GATES = {
  "lint-fix": [["oxlint", "--type-aware", "--fix"]],
  styles: [["lint:styles", ...STYLE_PATHS]],
  typecheck: [["i18n:check"], ["compiler"]],
  engineering: [["compiler"]],
  build: [["i18n:generate"], ["i18n:check"], ["generate:actions"], ["swagger:prepare"], ["billing:catalog:check"], ["bundler"]],
  lint: [["i18n:check"], ["docs:check"], ["check:structure"], ["oxlint", "--type-aware"], ["lint:styles", ...STYLE_PATHS], ["design-system:guides:check"], ["check:governance"]],
};

/** Decide whether one actual stage needs an explicitly resolved application. */
export function stageNeedsApplication({ name, project }) {
  return Object.hasOwn(APPLICATION_COMMANDS, name) || (name === "compiler" && project === undefined);
}

/** Select a native invocation without reading ambient context or discovering files. */
export function checkStagePlan({ name, args = [], project, context }) {
  const invocation = COMMANDS[name];
  if (!invocation) {
    throw new Error("Unknown check: " + name);
  }
  if (stageNeedsApplication({ name, project }) && !context) {
    throw new Error("Check planning requires an explicit application context: " + name);
  }
  const [command, ...fixedArgs] = invocation;
  const appCommand = APPLICATION_COMMANDS[name];
  if (appCommand) {
    return { name, command: process.execPath, args: ["packages/tooling/src/application/command.mjs", "--app", context.id, appCommand, ...args] };
  }
  if (name === "compiler") {
    return { name, command, args: [...fixedArgs, project ?? context.appRoot + "/tsconfig.json", ...args], ...(project === undefined ? {} : { repository: true }) };
  }
  return { name, command, args: [...fixedArgs, ...args], ...(REPOSITORY_STAGES.has(name) ? { repository: true } : {}) };
}

/** Gate and per-stage callers share this order, project choice and final arguments. */
export function gateStagePlan({ gate, args = [], context }) {
  const stages = GATES[gate];
  if (!stages) {
    throw new Error("Unknown check gate: " + gate);
  }
  return stages.map(([name, ...fixedArgs], index) => checkStagePlan({
    name, args: index === stages.length - 1 ? [...fixedArgs, ...args] : fixedArgs,
    project: gate === "engineering" ? ENGINEERING_PROJECT : undefined, context,
  }));
}

/** Context resolution belongs to the effect caller, once for an applicable gate. */
export function gateNeedsApplication({ gate }) {
  const stages = GATES[gate];
  if (!stages) {
    throw new Error("Unknown check gate: " + gate);
  }
  return stages.some(([name]) => stageNeedsApplication({ name, project: gate === "engineering" ? ENGINEERING_PROJECT : undefined }));
}
