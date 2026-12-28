#!/usr/bin/env node
import { parseArgs } from "node:util";
import { adaptNativeTelemetry } from "../../../../tools/trace-performance/telemetry.ts";
import { collectScenarioTelemetry } from "../../../../tools/trace-performance/scenario/scenario-collector.ts";
import { writeScenarioJson } from "../../../../tools/trace-performance/scenario/scenario-files.ts";

try {
  const { values } = parseArgs({ options: { account: { type: "string" }, service: { type: "string" }, from: { type: "string" }, to: { type: "string" },
    limit: { type: "string" }, "sampling-rate": { type: "string" }, output: { type: "string" }, help: { type: "boolean" } } });
  if (values.help) {
    process.stdout.write("Usage: node scripts/collect-scenario-telemetry.mjs --account ACCOUNT_ID --service WORKER --from EPOCH_MS --to EPOCH_MS --output PRIVATE.json [--limit 1000] [--sampling-rate 0.1]\nExplicit readonly native query, max 15 minutes/5000 events/8 MiB, 25s timeout; no secret discovery. Token: CLOUDFLARE_API_TOKEN in process environment only. Inputs: SCENARIO_COLLECT_ACCOUNT/SERVICE/FROM/TO/LIMIT/SAMPLING_RATE/OUTPUT, overridden by CLI. Output is required, exclusive mode0600; stdout is collection status and numeric span/invocation counts. Samples remain unverified. Exit 0 completed bounded collection, 2 invalid/failed, 3 partial.\n");
  } else {
    const output = values.output ?? process.env.SCENARIO_COLLECT_OUTPUT;
    const token = process.env.CLOUDFLARE_API_TOKEN;
    if (!output || !token) {
      throw new Error("Explicit private output and environment token are required.");
    }
    const capture = await collectScenarioTelemetry({
      accountId: values.account ?? process.env.SCENARIO_COLLECT_ACCOUNT ?? "",
      service: values.service ?? process.env.SCENARIO_COLLECT_SERVICE ?? "",
      fromMs: Number(values.from ?? process.env.SCENARIO_COLLECT_FROM), toMs: Number(values.to ?? process.env.SCENARIO_COLLECT_TO),
      limit: Number(values.limit ?? process.env.SCENARIO_COLLECT_LIMIT ?? 1000),
      headSamplingRate: Number(values["sampling-rate"] ?? process.env.SCENARIO_COLLECT_SAMPLING_RATE ?? 0.1), token,
    });
    await writeScenarioJson({ path: output, value: capture });
    const native = adaptNativeTelemetry(capture.telemetry);
    process.stdout.write(`${JSON.stringify({ queryStatus: capture.collection.queryStatus, truncated: capture.collection.truncated, spans: native.spans.length, invocations: native.invocations.length })}\n`);
    process.exitCode = capture.collection.queryStatus === "COMPLETED" && !capture.collection.truncated ? 0 : 3;
  }
} catch {
  process.stderr.write("Scenario telemetry collection failed or inputs/output are invalid. Private credentials, paths and provider payloads are omitted.\n");
  process.exitCode = 2;
}
