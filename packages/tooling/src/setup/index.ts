import { writeSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runSetup } from "./command.ts";
import { restartSetupWithEnvironment } from "./environment.ts";
import type { SetupReport } from "./report.ts";

function writeReport(report: SetupReport): void {
  if (process.env.SETUP_UI_REPORT_FD === "3") {
    // This internal pipe is optional; a closed observer must not interrupt committed setup work.
    try {
      writeSync(3, `${JSON.stringify(report)}\n`);
    } catch {
      console.error("Setup report observer disconnected; inspect command status and recheck the target.");
    }
  }
}

try {
  const bootstrappedCode = await restartSetupWithEnvironment({ entrypoint: fileURLToPath(import.meta.url) });
  process.exitCode = bootstrappedCode ?? await runSetup({ argv: process.argv.slice(2), onReport: writeReport });
} catch {
  console.error("Setup stopped. Review the structured findings and docs/setup.md before retrying; private diagnostics were withheld.");
  process.exitCode = 1;
}
