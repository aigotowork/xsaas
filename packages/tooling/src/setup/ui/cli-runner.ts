/** @aiPurpose Own the bounded setup CLI process, private report stream and process-group cancellation. */
import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";

import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { parseSetupReport, type SetupReport } from "../report.ts";
import { getSetupExecutionEnvironment } from "./settings.ts";

const OUTPUT_LIMIT = 262_144;

const JOB_TIMEOUT_MS = 900_000;

const KILL_GRACE_MS = 1_000;

interface SetupExecution {
  args: string[];
  adminPassword?: string;
  onOutput: (output: string) => void;
  onReport?: (report: SetupReport) => void;
}

export interface SetupRunner {
  run: (input: SetupExecution) => Promise<number>;
  stop: () => void;
}

/** @aiPurpose Own CLI output/report bounds, redaction and cancellable process lifetime.
 * @aiUsage Supply the host project root; call stop before disposing the wizard.
 */
export function createSetupRunner({ projectRoot }: { projectRoot: string }): SetupRunner {
  let stop = () => {};
  return {
    stop: () => stop(),
    run: ({ args, adminPassword, onOutput, onReport }) =>
      new Promise<number>((resolve) => {
        const environment = getSetupExecutionEnvironment();
        const secrets = getConfigDefinitions()
          .filter((definition) => definition.sensitive)
          .flatMap((definition) =>
            environment[definition.name] ? [environment[definition.name]!] : [],
          );
        if (adminPassword) {
          secrets.push(adminPassword);
        }
        if (environment.SETUP_ADMIN_PASSWORD) {
          secrets.push(environment.SETUP_ADMIN_PASSWORD);
        }
        const child: ChildProcess = spawn(
          process.execPath,
          [
            "--conditions=react-server",
            "--use-env-proxy",
            fileURLToPath(new URL("../index.ts", import.meta.url)),
            ...args,
          ],
          {
            cwd: projectRoot,
            // @ts-expect-error Worker augmentation requires deployment keys that native Node child environments may omit.
            env: {
              ...environment,
              SETUP_UI_REPORT_FD: "3",
              SETUP_ADMIN_PASSWORD:
                adminPassword || environment.SETUP_ADMIN_PASSWORD,
              WRANGLER_SEND_METRICS: "false",
            },
            stdio: ["ignore", "pipe", "pipe", "pipe"],
            detached: process.platform !== "win32",
            windowsHide: true,
          },
        );
        let output = "";
        let reportOutput = "";
        let interrupted = false;
        let finished = false;
        let forceKill: ReturnType<typeof setTimeout> | undefined;
        function kill(signal: NodeJS.Signals) {
          if (!child.pid) {
            return;
          }
          try {
            if (process.platform === "win32") {
              child.kill(signal);
            } else {
              process.kill(-child.pid, signal);
            }
          } catch {
            // The process may have exited between its last output and shutdown.
          }
        }
        stop = () => {
          if (interrupted) {
            return;
          }
          interrupted = true;
          kill("SIGTERM");
          forceKill = setTimeout(() => kill("SIGKILL"), KILL_GRACE_MS);
          forceKill.unref();
        };
        const timer = setTimeout(() => stop(), JOB_TIMEOUT_MS);
        function publish(flush = false) {
          // Hold partial lines so a credential split across output chunks is redacted before display.
          let safe = flush
            ? output
            : output.slice(0, output.lastIndexOf("\n") + 1);
          for (const secret of secrets) {
            safe = safe.replaceAll(secret, "[redacted]");
          }
          onOutput(safe);
        }
        function receive(chunk: Buffer) {
          output += chunk.toString();
          if (output.length > OUTPUT_LIMIT) {
            output = output.slice(0, OUTPUT_LIMIT);
            stop();
          }
          publish();
        }
        function receiveReport(chunk: Buffer) {
          reportOutput += chunk.toString();
          if (reportOutput.length > OUTPUT_LIMIT) {
            stop();
            return;
          }
          let newline = reportOutput.indexOf("\n");
          while (newline >= 0) {
            let line = reportOutput.slice(0, newline);
            reportOutput = reportOutput.slice(newline + 1);
            for (const secret of secrets) {
              line = line.replaceAll(JSON.stringify(secret).slice(1, -1), "[redacted]");
            }
            try {
              const report = parseSetupReport(JSON.parse(line));
              if (report) {
                onReport?.(report);
              }
            } catch {
              // A malformed diagnostic must not replace a previously valid report.
            }
            newline = reportOutput.indexOf("\n");
          }
        }
        function finish(code: number) {
          if (finished) {
            return;
          }
          finished = true;
          publish(true);
          clearTimeout(timer);
          clearTimeout(forceKill);
          stop = () => {};
          secrets.fill("");
          output = "";
          reportOutput = "";
          resolve(code);
        }
        child.stdout?.on("data", receive);
        child.stderr?.on("data", receive);
        child.stdio[3]?.on("data", receiveReport);
        child.once("error", () => finish(1));
        child.once("close", (code) => finish(interrupted ? 1 : (code ?? 1)));
      }),
  };
}
