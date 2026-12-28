#!/usr/bin/env node
import { readFile, stat } from "node:fs/promises";
import { parseArgs } from "node:util";
import { auditTracePerformance } from "../../../../tools/trace-performance/audit.ts";

const MAX_INPUT_BYTES = 16 * 1024 * 1024;
const HELP = `Usage: node scripts/audit-trace-performance.mjs --input CAPTURE.json --contract SCENARIOS.json

Audit a bounded native Cloudflare telemetry export against declared scenario populations.
No cloud calls, credential loading, prompts or writes. JSON report goes to stdout.

  --input FILE       Native capture with collection/sample coverage (TRACE_AUDIT_INPUT)
  --contract FILE    Version 1 scenario policy (TRACE_AUDIT_CONTRACT)
  --help             Show usage

Paths default to unset; explicit CLI options override environment inputs. Each file is
limited to 16 MiB. No config discovery or stdin reads. See docs/runtime/tracing.md.
Exit: 0 complete samples comply; 1 observed violation; 2 invalid input; 3 insufficient evidence.
`;

try {
  const { values } = parseArgs({ options: { input: { type: "string" }, contract: { type: "string" }, help: { type: "boolean" } } });
  if (values.help) {
    process.stdout.write(HELP);
  } else {
    const input = values.input ?? process.env.TRACE_AUDIT_INPUT;
    const contract = values.contract ?? process.env.TRACE_AUDIT_CONTRACT;
    if (!input || !contract) {
      process.stderr.write("Both --input and --contract are required. Use --help for the capture format.\n");
      process.exitCode = 2;
    } else {
      const [captureValue, contractValue] = await Promise.all([readJson(input), readJson(contract)]);
      const report = auditTracePerformance({ capture: captureValue, contract: contractValue });
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      process.exitCode = { pass: 0, violation: 1, insufficient: 3 }[report.status];
    }
  }
} catch {
  // Parser, filesystem and JSON errors may embed private paths or payload fragments.
  process.stderr.write("Trace audit input is invalid or unreadable. Check --help and the version 1 contracts in tools/trace-performance/contracts.ts.\n");
  process.exitCode = 2;
}

async function readJson(path) {
  const info = await stat(path);
  if (!info.isFile() || info.size > MAX_INPUT_BYTES) {
    throw new Error("Expected a bounded regular JSON file.");
  }
  const content = await readFile(path);
  if (content.length > MAX_INPUT_BYTES) {
    throw new Error("JSON input exceeds the byte limit.");
  }
  return JSON.parse(content.toString("utf8"));
}
