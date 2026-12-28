import { resolveApplicationContext, appAliases } from "../application/context.mjs";
import { isLocalHostname } from "@xsaas/saas-server/contracts/policy.ts";
/** @aiPurpose Run the shared SEO checks with bounded files, explicit site scope and complete reports. */
import { randomUUID } from "node:crypto";
import { open, link, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

import {
  SEO_CHECK_CLI_LIMITS, SEO_CHECK_INPUT_MAX_BYTES,
  type SeoCheckInput, type SeoCheckReport, type SeoCheckTransport,
} from "@xsaas/saas-server/modules/seo/checks/protocol/index.ts";

const application = resolveApplicationContext();
const ROOT = application.repoRoot;
const DEFAULT_LIMIT = 200;
const OPTIONS = {
  input: { type: "string" }, origin: { type: "string" }, limit: { type: "string" },
  cursor: { type: "string" }, format: { type: "string" }, output: { type: "string" },
  "fail-on": { type: "string" }, help: { type: "boolean" },
} as const;
const HELP = `SEO checks — inspect an exported, frozen SEO input.
Usage: node scripts/seo-check.ts <rules|http> --input FILE [options]
  rules              Evaluate the shared rules without network requests.
  http               Observe the configured site or an explicit loopback preview.
  --input FILE       Required JSON manifest, at most 10 MiB (SEO_CHECK_INPUT).
  --origin URL       HTTP origin only; default: input canonical origin (SEO_CHECK_ORIGIN).
  --limit N          Pages: default ${DEFAULT_LIMIT}, maximum ${SEO_CHECK_CLI_LIMITS.maxPages} (SEO_CHECK_LIMIT).
  --cursor VALUE     Continue the same frozen input (SEO_CHECK_CURSOR).
  --format text|json Default: text (SEO_CHECK_FORMAT).
  --output FILE      Save without replacing a file; default: stdout (SEO_CHECK_OUTPUT).
  --fail-on error|warning Default: error; fatal always fails (SEO_CHECK_FAIL_ON).
  --help             Show help without reading input or accessing the network.
Precedence: defaults < ENV < CLI. Paths are relative to the current directory.
Exit: 0 completed, 1 findings, 2 usage/input/scope, 3 incomplete/output, 130 SIGINT.
Examples:
  node scripts/seo-check.ts rules --input ./input.json --format json
  node scripts/seo-check.ts http --input ./input.json --origin http://127.0.0.1:8787
Reference: docs/seo/checks.md §7. Re-export current input before repeating a check.
`;

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args[0] === "--") {
    args.shift();
  }
  const controller = new AbortController();
  let interrupted = false;
  let outputError: Error | undefined;
  const interrupt = () => {
    interrupted = true;
    controller.abort();
  };
  const onOutputError = (error: Error) => {
    outputError = error;
    controller.abort(error);
  };
  process.on("SIGINT", interrupt);
  process.stdout.on("error", onOutputError);
  try {
    if (args.includes("--help") || args.length === 0) {
      await writeStdout(HELP);
      process.exitCode = args.length === 0 ? 2 : 0;
      return;
    }
    const options = parseOptions(args);
    const raw = await readInput({ path: options.input, signal: controller.signal });
    const { createServer } = await import("vite");
    const loader = await createServer({
      root: ROOT, configFile: false, envFile: false, logLevel: "silent",
      cacheDir: join(application.cacheRoot, "seo-check", String(process.pid)),
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      resolve: {
        alias: [
          ...appAliases(application).vite,
          { find: /^server-only$/, replacement: join(ROOT, "packages/tooling/src/utils/noop-module.mjs") },
        ],
      },
    });
    try {
      let report = await executeInputCheck({ loader, raw, options, signal: controller.signal });
      if (interrupted) {
        report = { ...report, execution: "cancelled" };
      }
      if (outputError) {
        throw outputError;
      }
      await writeReport({ report, options });
      process.exitCode = reportExitCode({ report, failOn: options.failOn, interrupted });
    } finally {
      await loader.close();
    }
  } catch (error) {
    reportExecutionError({ error, interrupted });
  } finally {
    process.removeListener("SIGINT", interrupt);
    process.stdout.removeListener("error", onOutputError);
  }
}

async function writeReport({ report, options }: { report: SeoCheckReport; options: ReturnType<typeof parseOptions> }): Promise<void> {
  const body = options.format === "json" ? `${JSON.stringify(report)}\n` : formatReport(report);
  if (options.output) {
    await publishReport({ path: options.output, body });
    if (options.format === "text") {
      await writeStdout(`Report saved: ${options.output}\n`);
    }
  } else {
    await writeStdout(body);
  }
}

function reportExecutionError({ error, interrupted }: { error: unknown; interrupted: boolean }): void {
  const code = error instanceof Error && "exitCode" in error && typeof error.exitCode === "number" ? error.exitCode : 3;
  const message = error instanceof Error ? error.message : "SEO check failed";
  const invalidInput = ["CHECK_INPUT_INVALID", "CHECK_INPUT_STALE", "CHECK_SCOPE_INVALID", "CHECK_TRANSPORT_INVALID"].includes(message);
  process.exitCode = interrupted ? 130 : invalidInput ? 2 : code;
  process.stderr.write(`seo-check: ${message}\n`);
}

async function executeInputCheck({ loader, raw, options, signal }: {
  loader: import("vite").ViteDevServer; raw: unknown; options: ReturnType<typeof parseOptions>; signal: AbortSignal;
}): Promise<SeoCheckReport> {
  const schema = await loader.ssrLoadModule("@xsaas/saas-server/modules/seo/schemas/seo-check.schema.ts") as typeof import("@xsaas/saas-server/modules/seo/schemas/seo-check.schema.ts");
  let input: SeoCheckInput;
  try {
    input = schema.parseSeoCheckInput(raw);
  } catch (cause) {
    throw usageError({ message: "Invalid SEO check input schema, version or candidate pairing.", cause });
  }
  const selection = { limit: options.limit, cursor: options.cursor };
  let report: SeoCheckReport;
  if (options.command === "rules") {
    const rules = await loader.ssrLoadModule("@xsaas/saas-server/modules/seo/checks/index.ts") as typeof import("@xsaas/saas-server/modules/seo/checks/index.ts");
    report = rules.evaluateSeoRules({ input, selection, now: Date.now });
  } else {
    const config = await loader.ssrLoadModule("@xsaas/app/config/constants.ts") as typeof import("@xsaas/app/config/constants.ts");
    const transport = createTransport({ input, origin: options.origin, configuredSiteUrl: config.SITE_URL });
    const responses = await loader.ssrLoadModule("@xsaas/saas-server/modules/seo/checks/index.ts") as typeof import("@xsaas/saas-server/modules/seo/checks/index.ts");
    report = await responses.checkSeoResponses({ input, selection, transport, limits: SEO_CHECK_CLI_LIMITS, signal });
  }
  return report;
}

function parseArguments(args: string[]) {
  let parsed;
  try {
    parsed = parseArgs({ args, options: OPTIONS, allowPositionals: true, strict: true, tokens: true });
  } catch (cause) {
    throw usageError({ message: cause instanceof Error ? cause.message : "Invalid arguments", cause });
  }
  const seen = new Set<string>();
  for (const token of parsed.tokens) {
    if (token.kind === "option") {
      if (seen.has(token.name)) {
        throw usageError({ message: `Duplicate option --${token.name}` });
      }
      seen.add(token.name);
    }
  }
  return parsed;
}

function parseOptions(args: string[]) {
  const parsed = parseArguments(args);
  const command = parsed.positionals[0];
  if (parsed.positionals.length !== 1 || (command !== "rules" && command !== "http")) {
    throw usageError({ message: "Choose exactly one command: rules or http. See --help." });
  }
  const inputOptions = readCliInputOptions({ values: parsed.values, command });
  const outputOptions = readCliOutputOptions(parsed.values);
  if (inputOptions.cursor === "" || outputOptions.output === "") {
    throw usageError({ message: "--cursor and --output cannot be empty." });
  }
  return { command, ...inputOptions, ...outputOptions };
}

function readCliInputOptions({ values, command }: { values: ReturnType<typeof parseArguments>["values"]; command: "rules" | "http" }) {
  const input = values.input ?? process.env.SEO_CHECK_INPUT;
  const origin = values.origin ?? process.env.SEO_CHECK_ORIGIN;
  const limit = values.limit ?? process.env.SEO_CHECK_LIMIT ?? String(DEFAULT_LIMIT);
  const cursor = values.cursor ?? process.env.SEO_CHECK_CURSOR;
  if (!input || input === "-") {
    throw usageError({ message: "--input FILE is required; stdin input is unsupported." });
  }
  if (command === "rules" && origin !== undefined) {
    throw usageError({ message: "--origin / SEO_CHECK_ORIGIN requires the http command." });
  }
  if (!/^[1-9]\d*$/.test(limit) || Number(limit) > SEO_CHECK_CLI_LIMITS.maxPages) {
    throw usageError({ message: `--limit must be an integer from 1 to ${SEO_CHECK_CLI_LIMITS.maxPages}.` });
  }
  return { input, origin, limit: Number(limit), cursor };
}

function readCliOutputOptions(values: ReturnType<typeof parseArguments>["values"]) {
  const format = values.format ?? process.env.SEO_CHECK_FORMAT ?? "text";
  const output = values.output ?? process.env.SEO_CHECK_OUTPUT;
  const failOn = values["fail-on"] ?? process.env.SEO_CHECK_FAIL_ON ?? "error";
  if (format !== "text" && format !== "json") {
    throw usageError({ message: "--format must be text or json." });
  }
  if (failOn !== "error" && failOn !== "warning") {
    throw usageError({ message: "--fail-on must be error or warning." });
  }
  return { format, output, failOn };
}

async function readInput({ path, signal }: { path: string; signal: AbortSignal }): Promise<unknown> {
  try {
    const file = await open(resolve(path), "r");
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > SEO_CHECK_INPUT_MAX_BYTES) {
        throw new Error("Input must be a regular file of at most 10 MiB.");
      }
      const chunks: Buffer[] = [];
      let bytes = 0;
      for await (const chunk of file.createReadStream({ autoClose: false, signal })) {
        bytes += chunk.length;
        if (bytes > SEO_CHECK_INPUT_MAX_BYTES) {
          throw new Error("Input exceeds 10 MiB.");
        }
        chunks.push(chunk);
      }
      return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
    } finally {
      await file.close();
    }
  } catch (cause) {
    throw usageError({ message: cause instanceof Error ? `Cannot read input: ${cause.message}` : "Cannot read input", cause });
  }
}

function createTransport({ input, origin, configuredSiteUrl }: { input: SeoCheckInput; origin?: string; configuredSiteUrl: string }): SeoCheckTransport {
  const canonical = parseCanonicalSite(input.basis.canonicalSiteUrl);
  const target = parseFetchOrigin({ origin, canonical });
  const preview = origin !== undefined && isLocalHostname(target.hostname);
  const configured = new URL(configuredSiteUrl);
  if (!preview && (target.protocol !== "https:" || target.origin !== configured.origin || canonical.origin !== configured.origin || canonical.pathname.replace(/\/$/, "") !== configured.pathname.replace(/\/$/, ""))) {
    throw usageError({ message: "HTTP checks require the configured canonical site or an explicit loopback --origin preview." });
  }
  return {
    now: Date.now, fetchOrigin: target.origin, runtimeKind: preview ? "local" : "node",
    fetch: (resource, init) => fetch(resource, { ...init, redirect: "manual", credentials: "omit" }),
  };
}

function parseCanonicalSite(value: string): URL {
  const canonical = new URL(value);
  if (!/^https?:$/.test(canonical.protocol) || canonical.username || canonical.password || canonical.search || canonical.hash || /[\s\u0000-\u001f\u007f]/.test(value)) {
    throw usageError({ message: "Input canonical site must be an HTTP(S) URL without credentials, query or fragment." });
  }
  return canonical;
}

function parseFetchOrigin({ origin, canonical }: { origin?: string; canonical: URL }): URL {
  let target: URL;
  try {
    target = new URL(origin ?? canonical.origin);
  } catch (cause) {
    throw usageError({ message: "--origin must be an HTTP(S) origin.", cause });
  }
  if (!/^https?:\/\/[^/?#\\]+\/?$/iu.test(origin ?? canonical.origin) || !/^https?:$/.test(target.protocol) || target.username || target.password || target.href !== `${target.origin}/` || /[\s\u0000-\u001f\u007f]/.test(origin ?? "")) {
    throw usageError({ message: "--origin must contain only scheme, hostname and optional port." });
  }
  return target;
}

async function publishReport({ path, body }: { path: string; body: string }): Promise<void> {
  const destination = resolve(path);
  const temporary = join(dirname(destination), `.seo-check-${process.pid}-${randomUUID()}.tmp`);
  const file = await open(temporary, "wx", 0o600);
  try {
    try {
      await file.writeFile(body, "utf8");
    } finally {
      await file.close();
    }
    await link(temporary, destination);
  } finally {
    await unlink(temporary);
  }
}

async function writeStdout(body: string): Promise<void> {
  await new Promise<void>((resolveWrite, reject) => {
    process.stdout.write(body, (error) => {
      if (error) {
        reject(error);
      } else {
        resolveWrite();
      }
    });
  });
}

function reportExitCode({ report, failOn, interrupted }: { report: SeoCheckReport; failOn: string; interrupted: boolean }): number {
  if (interrupted || report.execution === "cancelled") {
    return 130;
  }
  if (report.issueCounts.fatal > 0 || report.issueCounts.error > 0 || (failOn === "warning" && report.issueCounts.warning > 0)) {
    return 1;
  }
  if (report.execution !== "completed" || report.issueCounts.unverified > 0 || report.coverage.unverifiedTargets > 0 || report.coverage.truncated || report.coverage.omissions.length > 0) {
    return 3;
  }
  return 0;
}

function formatReport(report: SeoCheckReport): string {
  const counts = report.issueCounts;
  return [
    `SEO check ${report.reportId}: ${report.execution}`,
    `Coverage: ${report.coverage.checkedTargets}/${report.coverage.selectedTargets} selected targets; ${report.coverage.requestsUsed} requests`,
    `Issues: ${counts.fatal} fatal, ${counts.error} error, ${counts.warning} warning, ${counts.unverified} unverified`,
    ...report.issues.map((issue) => `${issue.level}: ${issue.ruleId} (${issue.targetId})`),
    ...(report.coverage.nextCursor ? [`Next cursor: ${report.coverage.nextCursor}`] : []),
    ...report.coverage.omissions.map((omission) => `Omission: ${omission}`),
    "",
  ].join("\n");
}

function usageError({ message, cause }: { message: string; cause?: unknown }) {
  return Object.assign(new Error(message, { cause }), { exitCode: 2 });
}

await main();
