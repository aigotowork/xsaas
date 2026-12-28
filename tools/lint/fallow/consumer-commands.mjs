import { parse } from "yaml";
import { orderedWorkflowJobs, workflowInputStates, workflowJobOutputs, workflowNeeds, workflowOutputOrigins, workflowValue } from "./workflow-values.mjs";

export const APPLICATION_LAUNCHER = "packages/tooling/src/application/run.mjs";
const NODE_VALUE_OPTIONS = new Set(["--import", "--require", "-r", "--conditions", "-C", "--env-file", "--env-file-if-exists", "--loader", "--experimental-loader", "--inspect-port", "--test-name-pattern", "--test-skip-pattern", "--test-concurrency", "--test-reporter", "--test-reporter-destination", "--input-type"]);
const NODE_BOOLEAN_OPTIONS = new Set(["--test", "--use-env-proxy", "--enable-source-maps", "--no-warnings", "--experimental-strip-types", "--disable-warning", "--inspect", "--inspect-brk"]);

/** Preserve quoted argv as data; never evaluate command substitutions. */
export function commandWords(command) {
  return (command.match(/"(?:\\.|[^"\\])*"|'[^']*'|[^\s;&|]+/gu) ?? []).map((word) => word.replace(/^["']|["']$/gu, ""));
}

/** Script arguments never become scripts; only Node's actual entry boundary does. */
export function nodeSourceArguments({ tokens }) {
  let index = 1;
  let testMode = false;
  while (tokens[index]?.startsWith("-")) {
    const option = tokens[index++];
    testMode ||= option === "--test";
    if (["--eval", "--print", "-e", "-p"].includes(option) || /^(?:--eval|--print)=/u.test(option)) {
      return null;
    }
    if (option === "--") {
      break;
    }
    if (NODE_VALUE_OPTIONS.has(option)) {
      if (!tokens[index]) {
        throw new Error(`Node option has no value: ${option}`);
      }
      index++;
    } else if (!NODE_VALUE_OPTIONS.has(option.split("=")[0]) && !NODE_BOOLEAN_OPTIONS.has(option.split("=")[0])) {
      throw new Error(`Unmodeled Node invocation option: ${option}`);
    }
  }
  if (testMode && (!tokens[index] || /\$|`/u.test(tokens[index]))) {
    throw new Error("Node test invocation requires explicit source inputs.");
  }
  if (!tokens[index] || /\$|`/u.test(tokens[index])) {
    return null;
  }
  const files = testMode ? tokens.slice(index) : [tokens[index]];
  return { index, files, testMode };
}

/** Read command provenance without executing shell, workflow actions or scripts. */
export function workflowCommands({ text, source, app, applications = [], selectionOutputs }) {
  const workflow = parse(text);
  const commands = [];
  const jobs = orderedWorkflowJobs({ workflow });
  for (const inputs of workflowInputStates({ workflow, applications })) {
    const outputs = {};
    for (const [jobId, job] of jobs) {
      const needs = Object.fromEntries(workflowNeeds({ job }).map((id) => [id, outputs[id] ?? {}]));
      const result = workflowJobCommands({ workflow, job, jobId, inputs, needs, source, app, selectionOutputs });
      commands.push(...result.commands);
      outputs[jobId] = result.outputs;
    }
  }
  return commands;
}

function workflowJobCommands({ workflow, job, jobId, inputs, needs, source, app, selectionOutputs }) {
  const commands = [];
  const steps = {};
  for (const matrix of matrixRows({ matrix: job.strategy?.matrix })) {
      if (app !== undefined && matrix.app && matrix.app !== app) {
        continue;
      }
      for (const step of job.steps ?? []) {
        if (!step.run || !applies({ condition: step.if, matrix })) {
          continue;
        }
        const merged = { ...workflow.env, ...job.env, ...step.env };
        const resolve = (value, env = {}) => workflowValue({ value, matrix, env, inputs, needs });
        const env = Object.fromEntries(Object.entries(merged).map(([key, value]) => [key, typeof value === "string" ? resolve(value) : value]));
        const cwd = resolve(step["working-directory"] ?? job.defaults?.run?.["working-directory"] ?? workflow.defaults?.run?.["working-directory"] ?? ".", env);
        const provenance = workflowOutputOrigins({ value: merged.XSAAS_APP, needs });
        for (const command of commandSegments(resolve(step.run, env))) {
          commands.push({ source, command, env, cwd, selectionProvenance: provenance });
          const produced = step.id && selectionOutputs?.({ command, cwd });
          if (produced) {
            const origin = { workflow: source, job: jobId, step: step.id, command, producer: produced.producer, module: produced.module, inputs };
            steps[step.id] = { ...steps[step.id], ...Object.fromEntries(Object.entries(produced.outputs).map(([key, value]) => [key, { value, provenance: [...provenance, { ...origin, output: key }] }])) };
          }
        }
      }
  }
  return { commands, outputs: workflowJobOutputs({ job, steps }) };
}

function matrixRows({ matrix }) {
  if (!matrix) {
    return [{}];
  }
  if (typeof matrix !== "object") {
    throw new Error("Dynamic workflow matrix has no finite native input context.");
  }
  let rows = [{}];
  for (const [key, values] of Object.entries(matrix)) {
    if (["include", "exclude"].includes(key)) {
      continue;
    }
    if (!Array.isArray(values)) {
      throw new Error(`Workflow matrix ${key} must be finite.`);
    }
    rows = rows.flatMap((row) => values.map((value) => ({ ...row, [key]: value })));
  }
  const original = Object.keys(matrix).every((key) => ["include", "exclude"].includes(key)) ? [] : rows;
  rows = original.map((row) => ({ ...row }));
  for (const included of matrix.include ?? []) {
    let merged = false;
    original.forEach((row, index) => {
      if (Object.entries(row).every(([key, value]) => !(key in included) || included[key] === value)) {
        Object.assign(rows[index], included);
        merged = true;
      }
    });
    if (!merged) {
      rows.push(included);
    }
  }
  return rows.filter((row) => !(matrix.exclude ?? []).some((excluded) => Object.entries(excluded).every(([key, value]) => row[key] === value)));
}

function applies({ condition, matrix }) {
  if (!condition) {
    return true;
  }
  const match = String(condition).match(/^(?:\$\{\{\s*)?matrix\.([\w-]+)\s*(==|!=)\s*['"]([^'"]+)['"](?:\s*\}\})?$/u);
  if (match) {
    return (matrix[match[1]] === match[3]) === (match[2] === "==");
  }
  if (/matrix\./u.test(condition)) {
    throw new Error(`Unresolved workflow selection condition: ${condition}`);
  }
  return true;
}

/** Separate invocation statements without evaluating shell syntax or quoted code. */
export function commandSegments(command) {
  const segments = [];
  let segment = "";
  let quote = null;
  const text = command.replace(/\\\r?\n/gu, " ");
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === "\\" && quote !== "'") {
      segment += char + (text[++index] ?? "");
    } else if (char === quote) {
      quote = null;
      segment += char;
    } else if (!quote && ["'", '"'].includes(char)) {
      quote = char;
      segment += char;
    } else if (!quote && [";", "&", "|", "\n"].includes(char)) {
      if (segment.trim()) {
        segments.push(segment.trim());
      }
      segment = "";
    } else {
      segment += char;
    }
  }
  if (quote) {
    throw new Error("Unterminated command quotation has no native invocation context.");
  }
  if (segment.trim()) {
    segments.push(segment.trim());
  }
  return segments;
}

/** Accept only commands with an explicit selected application; never first-fit. */
export function selectedInvocation({ input, app }) {
  const tokens = commandWords(input.command);
  const selections = new Set(tokens.flatMap((token, index) => token === "--app" ? [tokens[index + 1]] : token.startsWith("--app=") ? [token.slice(6)] : []));
  if (selections.size !== 1 || !selections.has(app)) {
    return null;
  }
  return { ...input, tokens };
}

/** Unwrap the actual launcher and optional supervisor, never arbitrary arguments. */
export function launchedCommand({ tokens }) {
  if (tokens[0] !== "node" || tokens[1] !== APPLICATION_LAUNCHER) {
    return [];
  }
  const separator = tokens.indexOf("--");
  if (separator !== 4 || tokens[2] !== "--app") {
    return [];
  }
  const command = tokens.slice(separator + 1);
  if (command[0] !== "node" || command[1] !== "scripts/checks/run.mjs") {
    return command;
  }
  const timeout = command[2] === "--unit" ? 3 : 2;
  if (!/^\d+$/u.test(command[timeout] ?? "")) {
    throw new Error("Invoked check supervisor has no finite command boundary.");
  }
  return command.slice(timeout + 1);
}
