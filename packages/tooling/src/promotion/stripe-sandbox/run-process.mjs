/** @aiPurpose Own bounded child capture, Stripe listener observation and process cleanup for the Sandbox runner. */
import { spawn } from "node:child_process";

const LISTENER_READY_TIMEOUT_MS = 30_000;
const CHILD_OUTPUT_LIMIT = 8_000_000;
const activeChildren = new Set();

/** @aiUsage Start the authorized Stripe CLI in the supplied source directory; caller must stop its process. */
export async function startStripeListener({ secretKey, forwardTo, cwd }) {
  const child = spawn("stripe", ["listen", "--skip-update", "--all-snapshot", "--events-from", "@self", "--forward-to", forwardTo], {
    cwd,
    detached: process.platform !== "win32",
    env: { ...baseChildEnvironment(), STRIPE_API_KEY: secretKey },
    stdio: ["ignore", "pipe", "pipe"],
  });
  activeChildren.add(child);
  let output = "";
  const lineBuffers = { stdout: "", stderr: "" };
  let webhookSecret = null;
  let secretConflict = false;
  let ready = false;
  const capture = { events: [], forwards: [], startedAt: new Date().toISOString() };
  const onOutput = ({ stream, chunk }) => {
    const text = chunk.toString();
    output = `${output}${text}`.slice(-64_000);
    lineBuffers[stream] += text;
    const lines = lineBuffers[stream].split("\n");
    lineBuffers[stream] = lines.pop() ?? "";
    for (const line of lines) {
      captureListenerLine({ line, capture });
    }
    ready ||= /\bready\b/i.test(output);
    const secrets = [...new Set(output.match(/\bwhsec_[A-Za-z0-9]+\b/g) ?? [])];
    if (secrets.length > 1) {
      secretConflict = true;
      return;
    }
    webhookSecret = secrets[0] ?? webhookSecret;
  };
  child.stdout.on("data", (chunk) => onOutput({ stream: "stdout", chunk }));
  child.stderr.on("data", (chunk) => onOutput({ stream: "stderr", chunk }));
  child.once("close", () => activeChildren.delete(child));
  try {
    await new Promise((resolveReady, rejectReady) => {
      const timeout = setTimeout(() => rejectReady(Object.assign(new Error("stripe_listener_timeout"), { code: "stripe_listener_timeout" })), LISTENER_READY_TIMEOUT_MS);
      const checkReady = () => {
        if (secretConflict) {
          clearTimeout(timeout);
          rejectReady(Object.assign(new Error("stripe_listener_signing_secret_ambiguous"), { code: "stripe_listener_signing_secret_ambiguous" }));
        } else if (ready && webhookSecret) {
          clearTimeout(timeout);
          resolveReady();
        }
      };
      child.stdout.on("data", checkReady);
      child.stderr.on("data", checkReady);
      child.once("error", () => {
        clearTimeout(timeout);
        rejectReady(Object.assign(new Error("stripe_listener_start_failed"), { code: "stripe_listener_start_failed" }));
      });
      child.once("close", () => {
        clearTimeout(timeout);
        rejectReady(Object.assign(new Error("stripe_listener_exited_before_ready"), { code: "stripe_listener_exited_before_ready" }));
      });
      checkReady();
    });
  } catch (error) {
    await stopChild(child);
    throw error;
  }
  return { process: child, webhookSecret, capture, flush: () => {
    for (const stream of ["stdout", "stderr"]) {
      if (lineBuffers[stream]) {
        captureListenerLine({ line: lineBuffers[stream], capture });
        lineBuffers[stream] = "";
      }
    }
  } };
}

function captureListenerLine({ line, capture }) {
  const received = line.match(/-->\s+([A-Za-z0-9_.]+)\s+\[(evt_[A-Za-z0-9]+)\]/);
  if (received) {
    const event = { type: received[1], id: received[2] };
    capture.events.push(event);
    return;
  }
  const forwarded = line.match(/<--\s+\[(\d{3})\]\s+(?:POST|PUT|PATCH|GET)\s+(https?:\/\/[^\s]+)/i);
  if (!forwarded) {
    return;
  }
  const explicitId = line.match(/\[(evt_[A-Za-z0-9]+)\]/)?.[1];
  let path = null;
  try {
    path = new URL(forwarded[2]).pathname;
  } catch {
    path = null;
  }
  capture.forwards.push({ eventId: explicitId ?? null, status: Number(forwarded[1]), path });
}

/** @aiUsage Capture one local child with bounded output and preserve its exit status. */
export async function runCaptured({ command, args, cwd, env }) {
  return new Promise((resolveResult, rejectResult) => {
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    activeChildren.add(child);
    let stdout = "";
    let stderr = "";
    let exceededLimit = false;
    const collect = (stream) => (chunk) => {
      const next = stream === "stdout" ? stdout + chunk.toString() : stderr + chunk.toString();
      if (next.length > CHILD_OUTPUT_LIMIT) {
        exceededLimit = true;
        void stopChild(child);
        return;
      }
      if (stream === "stdout") {
        stdout = next;
      } else {
        stderr = next;
      }
    };
    child.stdout.on("data", collect("stdout"));
    child.stderr.on("data", collect("stderr"));
    child.once("error", () => {
      activeChildren.delete(child);
      rejectResult(Object.assign(new Error("child_process_start_failed"), { code: "child_process_start_failed" }));
    });
    child.once("close", (code) => {
      activeChildren.delete(child);
      resolveResult({ exitCode: exceededLimit ? 1 : code ?? 1, stdout, stderr });
    });
  });
}

/** @aiUsage Install runner signal handlers once before spawning owned children. */
export function installSignalHandlers() {
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      for (const child of activeChildren) {
        terminateChild(child, "SIGTERM");
      }
      process.exitCode = signal === "SIGINT" ? 130 : 143;
    });
  }
}

/** @aiUsage Stop an owned child and wait for close, escalating only after the existing grace period. */
export async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  terminateChild(child, "SIGTERM");
  await Promise.race([
    new Promise((resolveClose) => {
      child.once("close", () => resolveClose());
    }),
    new Promise((resolveTimeout) => {
      setTimeout(() => resolveTimeout(), 3_000);
    }),
  ]);
  if (child.exitCode === null && child.signalCode === null) {
    terminateChild(child, "SIGKILL");
    await new Promise((resolveClose) => {
      child.once("close", () => resolveClose());
    });
  }
}

function terminateChild(child, signal) {
  try {
    if (process.platform !== "win32" && child.pid) {
      process.kill(-child.pid, signal);
    } else {
      child.kill(signal);
    }
  } catch {
    child.kill(signal);
  }
}

/** @aiUsage Copy only the existing runner allowlist; callers explicitly supply scoped secrets. */
export function baseChildEnvironment() {
  const allowed = ["PATH", "HOME", "TMPDIR", "TMP", "TEMP", "SHELL", "LANG", "LC_ALL", "CI", "GITHUB_ACTIONS",
    "FORCE_COLOR", "TERM", "PNPM_HOME", "COREPACK_HOME"];
  return Object.fromEntries(allowed.flatMap((name) => typeof process.env[name] === "string" ? [[name, process.env[name]]] : []));
}
