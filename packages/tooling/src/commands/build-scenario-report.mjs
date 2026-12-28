#!/usr/bin/env node
import { parseArgs } from "node:util";
import { buildScenarioReport } from "../../../../tools/trace-performance/scenario-report.ts";
import { readScenarioJson, writeScenarioJson } from "../../../../tools/trace-performance/scenario/scenario-files.ts";

try {
  const { values } = parseArgs({ options: { browser: { type: "string" }, capture: { type: "string" }, policy: { type: "string" }, output: { type: "string" }, help: { type: "boolean" } } });
  if (values.help) {
    process.stdout.write("Usage: node scripts/build-scenario-report.mjs --browser PRIVATE.json --capture CAPTURE.json --policy POLICY.json [--output REPORT.json]\nNo cloud calls. Inputs default to SCENARIO_REPORT_BROWSER/CAPTURE/POLICY; output defaults to stdout (SCENARIO_REPORT_OUTPUT). CLI overrides ENV. Files are bounded to 8 MiB; named output is exclusive mode0600. Exit 0 pass, 1 violation, 2 invalid input, 3 insufficient.\n");
  } else {
    const browser = values.browser ?? process.env.SCENARIO_REPORT_BROWSER;
    const capture = values.capture ?? process.env.SCENARIO_REPORT_CAPTURE;
    const policy = values.policy ?? process.env.SCENARIO_REPORT_POLICY;
    const output = values.output ?? process.env.SCENARIO_REPORT_OUTPUT;
    if (!browser || !capture || !policy) {
      throw new Error("Missing explicit scenario inputs.");
    }
    const [browserValue, captureValue, policyValue] = await Promise.all([readScenarioJson(browser), readScenarioJson(capture), readScenarioJson(policy)]);
    const report = buildScenarioReport({ browser: browserValue, capture: captureValue, policy: policyValue });
    if (output) {
      await writeScenarioJson({ path: output, value: report });
    } else {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    }
    process.exitCode = { pass: 0, violation: 1, insufficient: 3 }[report.coverage.status];
  }
} catch {
  process.stderr.write("Scenario report inputs or output are invalid/unavailable. Use --help; private paths/payloads are omitted.\n");
  process.exitCode = 2;
}
