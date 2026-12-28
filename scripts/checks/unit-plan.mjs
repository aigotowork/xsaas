import { parseCLI } from "vitest/node";

/** Select runners from explicit discovery results without reading the filesystem. */
export function unitSelection({ args = [], native }) {
  const nativeOnly = args.includes("--native");
  const selection = args.filter((argument) => argument !== "--native");
  const forwarded = selection[0] === "--" ? selection.slice(1) : selection;
  const vitestArgs = ["run", "--config", "vitest.unit.config.ts", ...forwarded];
  const { filter, options } = parseCLI(["vitest", ...vitestArgs]);
  const filters = filter.map((item) => item.replaceAll("\\", "/").replace(/^\.\//, ""));
  const selected = filters.length ? native.filter((file) => filters.some((item) => file.includes(item))) : native;
  const needsCandidates = !nativeOnly && selected.length > 0 && filters.length > 0 && !options.help;
  return { nativeOnly, vitestArgs, options, filters, selected, needsCandidates };
}

/** The actual runner and input provider consume this same ordered native plan. */
export function unitStagePlan({ selection, candidates = [] }) {
  const { nativeOnly, vitestArgs, options, filters, selected, needsCandidates } = selection;
  const stages = [];
  const runVitest = !nativeOnly && (!needsCandidates || candidates.some((file) => filters.some((item) => file.replaceAll("\\", "/").includes(item))));
  if (runVitest) {
    stages.push({ name: "vitest", command: process.execPath, args: ["scripts/checks/run.mjs", "--unit", "900", "vitest", ...vitestArgs] });
  }
  if (selected.length && !options.help) {
    const pattern = options.testNamePattern ? ["--test-name-pattern", String(options.testNamePattern)] : [];
    stages.push({ name: "native", command: process.execPath, args: ["scripts/checks/run.mjs", "120", process.execPath, "--test", "--test-concurrency=1", ...pattern, ...selected] });
  } else if (nativeOnly && !options.help) {
    throw new Error("No native unit tests match the selection; refusing an empty native run.");
  }
  return stages;
}
