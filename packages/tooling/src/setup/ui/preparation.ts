import { resolveApplicationContext } from "../../application/context.mjs";
/** @aiPurpose Run only fixed preparation commands with cancellable processes and bounded private-safe output. */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { randomUUID } from "node:crypto";
import { stripVTControlCharacters } from "node:util";

import type { ConfigEnvironment } from "@xsaas/app/config/contracts.ts";
import { PREPARATION_COMMANDS, type PreparationActionId, type PreparationJob } from "./preparation-contracts.ts";
import { getSetupExecutionEnvironment } from "./settings.ts";

const PROJECT_ROOT = resolveApplicationContext().hostRoot;
const OUTPUT_LIMIT = 65_536;
const CHECK_TIMEOUT_MS = 60_000;
const LOGIN_TIMEOUT_MS = 600_000;
const KILL_GRACE_MS = 1_000;

export interface PreparationExecution {
  command: string;
  args: readonly string[];
  env: ConfigEnvironment;
  signal: AbortSignal;
  /** Each call supplies a new chunk, never the cumulative output. */
  onOutput: (chunk: string) => void;
}

export interface PreparationRunner {
  run: (input: PreparationExecution) => Promise<number>;
}

export interface PreparationActionsController {
  current: () => PreparationJob | undefined;
  start: (input: { action: unknown }) => PreparationJob;
  cancel: (input: { jobId: string }) => PreparationJob;
  stop: () => void;
}

/** @aiPurpose Own one preparation job; the host gates it against setup and settings mutations.
 * @aiUsage Inject the settings owner's fresh execution environment; tests inject a runner and never authenticate.
 * @aiBehavior No work starts on construction. Only start with an allowlisted ID can spawn a process.
 */
export function createPreparationActions({
  runner = { run: runPreparationCommand },
  getEnvironment = () => getSetupExecutionEnvironment(),
}: {
  runner?: PreparationRunner;
  getEnvironment?: () => ConfigEnvironment;
} = {}): PreparationActionsController {
  let job: PreparationJob | undefined;
  let controller: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let executing = false;

  function finish({ current, code, reason }: { current: PreparationJob; code: number; reason?: PreparationJob["reason"] }) {
    if (current.state !== "running") {
      return;
    }
    clearTimeout(timer);
    current.state = code === 0 ? "succeeded" : "failed";
    current.code = code;
    current.reason = reason;
    current.finishedAt = Date.now();
  }

  function start({ action }: { action: unknown }): PreparationJob {
    if (typeof action !== "string" || !Object.hasOwn(PREPARATION_COMMANDS, action)) {
      throw new Error("invalid-action");
    }
    if (executing) {
      throw new Error("preparation-running");
    }
    const id = action as PreparationActionId;
    const command = PREPARATION_COMMANDS[id];
    const env: Record<string, string | undefined> = { ...getEnvironment(), CI: "true", GH_PROMPT_DISABLED: "1", GH_PAGER: "cat", NO_COLOR: "1", WRANGLER_SEND_METRICS: "false", NODE_USE_ENV_PROXY: "1" };
    const secrets = privateValues(env);
    delete env.SETUP_ADMIN_PASSWORD;
    // Login must establish local OAuth rather than silently authenticate through a supplied API token.
    if (id === "github-login") {
      for (const name of ["GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN"]) {
        Reflect.deleteProperty(env, name);
      }
    }
    if (id === "wrangler-login") {
      for (const name of ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_API_KEY", "CF_API_TOKEN", "CF_API_KEY"]) {
        Reflect.deleteProperty(env, name);
      }
    }
    const current: PreparationJob = { id: randomUUID(), action: id, state: "running", output: "" };
    job = current;
    executing = true;
    controller = new AbortController();
    const signal = controller.signal;
    let raw = "";
    timer = setTimeout(() => {
      finish({ current, code: 124, reason: "timeout" });
      controller?.abort();
    }, id.endsWith("-login") ? LOGIN_TIMEOUT_MS : CHECK_TIMEOUT_MS);
    timer.unref();
    void Promise.resolve().then(() => runner.run({
      command: command.command === "node" ? process.execPath : command.command,
      args: command.args,
      env,
      signal,
      onOutput: (chunk) => {
        if (current.state !== "running") {
          return;
        }
        raw += chunk.slice(0, OUTPUT_LIMIT - raw.length);
        current.output = safeOutput({ raw, secrets });
        if (raw.length >= OUTPUT_LIMIT) {
          finish({ current, code: 124, reason: "output-limit" });
          controller?.abort();
        }
      },
    })).then((code) => finish({ current, code })).catch(() => finish({ current, code: 127, reason: "start-failed" })).finally(() => {
      executing = false;
    });
    return current;
  }

  function cancel({ jobId }: { jobId: string }): PreparationJob {
    if (!job || job.id !== jobId) {
      throw new Error("preparation-not-found");
    }
    if (job.state === "running") {
      clearTimeout(timer);
      job.state = "cancelled";
      job.finishedAt = Date.now();
      controller?.abort();
    }
    return job;
  }

  return {
    current: () => job,
    start,
    cancel,
    stop: () => {
      if (job) {
        cancel({ jobId: job.id });
      }
    },
  };
}

function runPreparationCommand({ command, args, env, signal, onOutput }: PreparationExecution): Promise<number> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      resolve(130);
      return;
    }
    const child: ChildProcessWithoutNullStreams = spawn(command, [...args], {
      cwd: PROJECT_ROOT,
      // @ts-expect-error Worker augmentation requires deployment keys that native Node child environments may omit.
      env,
      stdio: ["pipe", "pipe", "pipe"],
      detached: process.platform !== "win32", windowsHide: true,
    });
    let forceKill: ReturnType<typeof setTimeout> | undefined;
    function kill(signalName: NodeJS.Signals) {
      if (!child.pid) {
        return;
      }
      try {
        if (process.platform === "win32") {
          child.kill(signalName);
        } else {
          process.kill(-child.pid, signalName);
        }
      } catch {
        // The process may have exited between the abort and the signal.
      }
    }
    function abort() {
      kill("SIGTERM");
      forceKill = setTimeout(() => kill("SIGKILL"), KILL_GRACE_MS);
      forceKill.unref();
    }
    signal.addEventListener("abort", abort, { once: true });
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", onOutput);
    child.stderr.on("data", onOutput);
    child.stdin.on("error", () => {
      // A missing command or rejected flag may close stdin before consuming the fixed input.
    });
    // gh's web flow can ask for Enter before opening a browser; no arbitrary stdin is exposed.
    child.stdin.end(command === "gh" && args.includes("login") ? "\n" : undefined);
    child.once("error", () => reject(new Error("preparation-start-failed")));
    child.once("close", (code) => {
      clearTimeout(forceKill);
      signal.removeEventListener("abort", abort);
      resolve(code ?? 1);
    });
  });
}

function privateValues(env: ConfigEnvironment): string[] {
  const values = Object.entries(env)
    .filter(([key, value]) => value && /SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE_KEY|PROXY/i.test(key))
    .flatMap(([, value]) => value ? [value] : []);
  for (const value of [...values]) {
    try {
      const url = new URL(value);
      if (url.password) {
        values.push(url.password, decodeURIComponent(url.password));
      }
      if (url.username) {
        values.push(url.username, decodeURIComponent(url.username));
      }
    } catch {
      // Most credentials are opaque strings rather than proxy URLs.
    }
  }
  return [...new Set(values)].sort((left, right) => right.length - left.length);
}

function safeOutput({ raw, secrets }: { raw: string; secrets: string[] }): string {
  let output = stripVTControlCharacters(raw).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
  for (const secret of secrets) {
    output = output.replaceAll(secret, "[redacted]");
    // Hide a secret split between chunks before the following chunk makes it recognizable.
    for (let length = Math.min(secret.length - 1, output.length); length > 0; length -= 1) {
      if (output.endsWith(secret.slice(0, length))) {
        output = output.slice(0, -length) + "[redacted]";
        break;
      }
    }
  }
  return output.replace(/\b(?:gh[pousr]_|github_pat_|(?:sk|rk)_(?:live|test)_)[A-Za-z0-9_]*/g, "[redacted]")
    .replace(/(Bearer\s+)\S+/gi, "$1[redacted]")
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, "$1[redacted]@").slice(0, OUTPUT_LIMIT);
}
