import { resolveApplicationContext } from "../application/context.mjs";
import { mkdir, readFile, rm, appendFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

import { DEPLOYMENT_LIMITS, deploymentArtifactMetrics, deploymentArtifactViolations, inspectDeploymentArtifact } from "../build/deployment-artifact.mjs";
import { metricsHistoryPath } from "../utils/metrics.mjs";

const application = resolveApplicationContext();
const HELP = `Usage: node packages/tooling/src/application/run.mjs --app <id> -- node packages/tooling/src/operations/check-deployment-artifact.mjs [--config PATH] [--output PATH] [--plan free|paid|unknown]
Inspect an existing module Worker build with Wrangler's local dry-run; no application build or upload.
Defaults: --config apps/<id>/.build/host/server/wrangler.json --output apps/<id>/.build/deployment-artifact.json --plan unknown
Reads optional .bundle-analysis source attribution and the package-named metrics history.
Writes a numeric JSON report and prints headroom/growth; also appends to GITHUB_STEP_SUMMARY if set.
Exit 0: local size checks passed. Exit 1: limit exceeded or inspection failed.
Unknown plan checks the 100,000 universal maximum; Free eligibility above 20,000 remains unverified.
Map gzip is an informational local per-part estimate; Cloudflare still validates the uploaded artifact.
See docs/runtime/worker-hot-path-and-bundle-size.md for populations and limitations.
`;

try {
  const { values } = parseArgs({ options: {
    config: { type: "string", default: join(application.hostOutputRoot, "server/wrangler.json") },
    output: { type: "string", default: join(application.outputRoot, "deployment-artifact.json") },
    plan: { type: "string", default: "unknown" },
    help: { type: "boolean", short: "h", default: false },
  } });
  if (values.help) {
    process.stdout.write(HELP);
  } else {
    await rm(values.output, { force: true });
    const report = await inspectDeploymentArtifact({ configPath: values.config, plan: values.plan, analysisDirectory: join(application.outputRoot, "bundle-analysis") });
    const violations = deploymentArtifactViolations(report);
    const metrics = {
      totalUploadBytes: report.worker.uncompressedBytes,
      gzipBytes: report.worker.gzipBytes,
      ...deploymentArtifactMetrics(report),
    };
    const previous = await readPreviousMetrics();
    const rows = [
      ["Worker (uncompressed)", "totalUploadBytes", DEPLOYMENT_LIMITS.workerBytes],
      ["Worker gzip (informational)", "gzipBytes", null],
      ["Encoded server maps", "sourceMapEncodedBytes", DEPLOYMENT_LIMITS.sourceMapEncodedBytes],
      ["Server maps gzip (informational estimate)", "sourceMapGzipBytes", DEPLOYMENT_LIMITS.sourceMapGzipBytes],
      ["CDN asset bytes", "assetBytes", null],
      ["Largest CDN asset", "assetLargestBytes", DEPLOYMENT_LIMITS.assetBytes],
      [`CDN asset count (${values.plan})`, "assetCount", DEPLOYMENT_LIMITS.assetCount[values.plan]],
      ["Static startup closure bytes", "startupClosureBytes", null],
    ];
    const summary = [
      "| Population | Measured | Limit | Headroom | Change since last deploy |",
      "| --- | ---: | ---: | ---: | ---: |",
      ...rows.map(([label, field, limit]) => `| ${label} | ${metrics[field]} | ${limit ?? "—"} | ${limit === null ? "—" : limit - metrics[field]} | ${typeof previous[field] === "number" ? metrics[field] - previous[field] : "—"} |`),
      "",
      `Worker modules: ${report.worker.moduleCount}; uploaded server maps: ${report.sourceMaps.count}; static startup modules: ${report.startupClosure.moduleCount}.`,
      "",
      ...(report.plan === "unknown" ? [
        `Workers plan is undeclared. Free asset-count headroom: ${DEPLOYMENT_LIMITS.assetCount.free - report.assets.count}; Paid headroom: ${DEPLOYMENT_LIMITS.assetCount.paid - report.assets.count}. Above the Free ceiling, account eligibility remains unverified.`,
        "",
      ] : []),
      "Largest Worker modules (bytes): " + report.largestModules.map((item) => `${item.name}: ${item.bytes}`).join(", "),
      "",
      report.largestSourceGroups === null ? "Rendered source attribution unavailable; use the existing ANALYZE_BUNDLE=1 build output." :
        "Largest source groups (rendered bytes; attribution, not upload totals): " + report.largestSourceGroups.map((item) => `${item.name}: ${item.bytes}`).join(", "),
      "",
      "Map gzip and its headroom are informational estimates, excluded from pass/fail. Startup closure bytes do not measure startup CPU.",
      "Historical Worker sizes may be rounded from Wrangler logs; tiny deltas can be display rounding.",
      violations.length === 0 ? "Local artifact size checks passed; Cloudflare validation and existing acceptance gates still apply." :
        violations.map((budget) => `${budget.name}: ${budget.actual} exceeds ${budget.limit}`).join("\n"),
      "",
    ].join("\n");
    await mkdir(dirname(values.output), { recursive: true });
    await writeFile(values.output, JSON.stringify({ ...report, violations }, null, 2) + "\n");
    process.stdout.write(summary);
    if (process.env.GITHUB_STEP_SUMMARY) {
      await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
    }
    if (violations.length > 0) {
      process.exitCode = 1;
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

async function readPreviousMetrics() {
  try {
    const history = await readFile(metricsHistoryPath({ context: application }), "utf8");
    return JSON.parse(history.trim().split("\n").at(-1));
  } catch (error) {
    if (error.code === "ENOENT") {
      return {};
    }
    throw error;
  }
}
