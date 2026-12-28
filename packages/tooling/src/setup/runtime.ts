import { resolveApplicationContext } from "../application/context.mjs";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";

import type { CommandInput, CommandResult } from "./contracts.ts";

const COMMAND_TIMEOUT_MS = 180_000;
const COMMAND_KILL_GRACE_MS = 1_000;
const COMMAND_OUTPUT_LIMIT = 2 * 1024 * 1024;
const SECRET_INPUT_LIMIT = 8192;
const PROJECT_ROOT = resolveApplicationContext().hostRoot;

export function runCommand(input: CommandInput): Promise<CommandResult> {
  return new Promise((resolve) => {
    const childEnv: NodeJS.ProcessEnv = { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false", ...input.env };
    delete childEnv.SETUP_ADMIN_PASSWORD;
    const child = spawn(input.command, input.args ?? [], {
      cwd: PROJECT_ROOT,
      env: childEnv,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    let stopped = false;
    let forceKill: ReturnType<typeof setTimeout> | undefined;
    function stop() {
      if (stopped) {
        return;
      }
      stopped = true;
      child.kill("SIGTERM");
      forceKill = setTimeout(() => child.kill("SIGKILL"), COMMAND_KILL_GRACE_MS);
      forceKill.unref();
    }
    const timer = setTimeout(stop, COMMAND_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      const remaining = COMMAND_OUTPUT_LIMIT - stdout.length - stderr.length;
      stdout += chunk.toString().slice(0, remaining);
      if (stdout.length + stderr.length >= COMMAND_OUTPUT_LIMIT) {
        stop();
      }
    });
    child.stderr.on("data", (chunk: Buffer) => {
      const remaining = COMMAND_OUTPUT_LIMIT - stdout.length - stderr.length;
      stderr += chunk.toString().slice(0, remaining);
      if (stdout.length + stderr.length >= COMMAND_OUTPUT_LIMIT) {
        stop();
      }
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve({ code: 127, stdout: "", stderr: `Unable to start ${input.command}.` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      clearTimeout(forceKill);
      resolve({ code: stopped ? 124 : code ?? 1, stdout, stderr });
    });
    child.stdin.on("error", () => {
      // A command can reject its arguments before consuming stdin.
    });
    child.stdin.end(input.input);
  });
}

export async function promptLine({ label, defaultValue = "" }: { label: string; defaultValue?: string }): Promise<string> {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await terminal.question(`${label}${defaultValue ? ` [${defaultValue}]` : ""}: `);
    return answer.trim() || defaultValue;
  } finally {
    terminal.close();
  }
}

export async function promptSecret({ label, trim = true }: { label: string; trim?: boolean }): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error("Secret input requires a terminal; set the value in the ignored .env file instead.");
  }
  const previousRaw = process.stdin.isRaw;
  process.stdout.write(`${label} (hidden; Enter to skip): `);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  try {
    const result = await new Promise<string>((resolve, reject) => {
      let value = "";
      function onData(chunk: Buffer) {
        for (const character of chunk.toString()) {
          if (character === "\u0003") {
            finish();
            reject(new Error("Setup cancelled. Run the check again before resuming any interrupted operation."));
            return;
          }
          if (character === "\r" || character === "\n") {
            finish();
            resolve(value);
            return;
          }
          if (character === "\u007f" || character === "\b") {
            value = value.slice(0, -1);
          } else if (character >= " " && value.length < SECRET_INPUT_LIMIT) {
            value += character;
          }
        }
      }
      function finish() {
        process.stdin.off("data", onData);
      }
      process.stdin.on("data", onData);
    });
    return trim ? result.trim() : result;
  } finally {
    process.stdin.setRawMode(previousRaw);
    process.stdin.pause();
    process.stdout.write("\n");
  }
}
