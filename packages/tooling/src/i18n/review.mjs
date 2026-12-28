import { resolveApplicationContext } from "../application/context.mjs";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { acceptReview, acknowledgeCorrection, checkReview, cleanupReview, createImportedBaseline } from "./review-rules.mjs";

const DEFAULT_ROOT = resolveApplicationContext().appRoot;
const COMMAND_OPTIONS = {
  check: [],
  baseline: ["reason", "source-locale"],
  accept: ["key", "locale"],
  correction: ["key", "reason"],
  cleanup: ["key"],
};
const HELP = `Check exact source copy and explicit translation acknowledgments.
Usage: pnpm i18n:review [check|baseline|accept|correction|cleanup] [options]

check       Read-only check (default); never updates review state.
baseline    Import existing catalogs ONCE; requires --reason TEXT.
accept      Record explicit translation review; requires --key KEY and --locale LOCALE.
correction  Acknowledge meaning-preserving source correction; --key KEY --reason TEXT.
cleanup     Remove a deleted source record; requires --key KEY.

--key KEY              Exact dotted key; repeat for multiple keys (no glob matching).
--locale LOCALE        Authored locale reviewed; repeat for multiple locales.
--reason TEXT          Required explanation for correction or baseline import.
--source-locale LOCALE Baseline source locale; default en, then stored in the ledger.
--root PATH            Repository root; default script repository (I18N_REVIEW_ROOT override).
--help                 Show help without reading catalogs or writing state.

Examples:
  pnpm i18n:review
  pnpm i18n:review accept --key Client.Common.save --locale es --locale zh
  pnpm i18n:review correction --key Client.Common.save --reason "Spelling only; meaning unchanged"
Guide: docs/i18n/translation-review.md
`;

/** CLI adapter; returns output and status, and writes only for explicit mutation commands. */
export async function runReview({ args, root = process.env.I18N_REVIEW_ROOT ?? DEFAULT_ROOT, catalogs: providedCatalogs }) {
  const { command, values } = parseReviewArguments(args);
  if (values.help) {
    return { exitCode: 0, output: HELP };
  }
  requireCommandOptions({ command, values });
  const repositoryRoot = resolve(values.root ?? root);
  const statePath = resolve(repositoryRoot, "messages/review-state.json");
  const ledger = await readLedger(statePath);
  if (command === "baseline" && ledger !== undefined) {
    throw new Error("Baseline already exists; use accept, correction or cleanup. Baseline never replaces existing review state.");
  }
  const { readCatalogs } = await import("./catalogs.mjs");
  const catalogs = providedCatalogs ?? await readCatalogs({ root: repositoryRoot });
  if (command === "check") {
    return checkReviewResult({ catalogs, ledger });
  }
  const next = applyReviewCommand({ command, catalogs, ledger, values });
  await writeLedger({ statePath, ledger: next });
  const problems = checkReview({ catalogs, ledger: next });
  return {
    exitCode: 0,
    output: `${command}: saved review state. ${problems.length} remaining review problem(s); run check for details.`,
  };
}

function parseReviewArguments(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      key: { type: "string", multiple: true },
      locale: { type: "string", multiple: true },
      reason: { type: "string" },
      "source-locale": { type: "string" },
      root: { type: "string" },
      help: { type: "boolean" },
    },
  });
  const command = positionals[0] ?? "check";
  if (positionals.length > 1 || !Object.hasOwn(COMMAND_OPTIONS, command)) {
    throw new Error("Choose check, baseline, accept, correction or cleanup. See --help.");
  }
  return { command, values };
}

function requireCommandOptions({ command, values }) {
  for (const option of Object.keys(values)) {
    if (option !== "root" && !COMMAND_OPTIONS[command].includes(option)) {
      throw new Error(`--${option} is not supported by ${command}. See --help.`);
    }
  }
}

function checkReviewResult({ catalogs, ledger }) {
  const problems = checkReview({ catalogs, ledger });
  return {
    exitCode: problems.length > 0 ? 1 : 0,
    output: problems.length > 0 ? problems.map((problem) => problem.message).join("\n") : "Translation source review is current.",
  };
}

function applyReviewCommand({ command, catalogs, ledger, values }) {
  const input = { catalogs, ledger, keys: values.key, locales: values.locale, reason: values.reason };
  switch (command) {
    case "baseline":
      return createImportedBaseline({ catalogs, sourceLocale: values["source-locale"] ?? "en", reason: values.reason });
    case "accept":
      return acceptReview(input);
    case "correction":
      return acknowledgeCorrection(input);
    case "cleanup":
      return cleanupReview(input);
  }
}

async function readLedger(statePath) {
  try {
    return JSON.parse(await readFile(statePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

async function writeLedger({ statePath, ledger }) {
  const temporaryPath = `${statePath}.${process.pid}.tmp`;
  try {
    await writeFile(temporaryPath, `${JSON.stringify(ledger, null, 2)}\n`, { flag: "wx" });
    await rename(temporaryPath, statePath);
  } finally {
    await unlink(temporaryPath).catch((error) => {
      if (error.code !== "ENOENT") {
        throw error;
      }
    });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const result = await runReview({ args: process.argv.slice(2) });
    if (result.exitCode === 0) {
      console.log(result.output);
    } else {
      console.error(result.output);
    }
    process.exitCode = result.exitCode;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
