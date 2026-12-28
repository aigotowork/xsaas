import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { parseEnv } from "node:util";

/** Replace assigned keys once, preserving other values/comments and committing a private file atomically. */
export function upsertEnvVars({ filePath, entries }) {
  const values = new Map();
  for (const [key, value] of entries) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || typeof value !== "string") {
      throw new Error("Environment updates require valid variable names and string values.");
    }
    values.set(key, serializeValue({ key, value }));
  }

  let content = "";
  try {
    content = readFileSync(filePath, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }

  const { result, updated, appended } = mergeAssignments({ content, values });
  const temporaryPath = join(dirname(filePath), `.${basename(filePath)}.${randomUUID()}.tmp`);
  try {
    writeFileSync(temporaryPath, result, { encoding: "utf8", flag: "wx", mode: 0o600 });
    renameSync(temporaryPath, filePath);
  } finally {
    rmSync(temporaryPath, { force: true });
  }
  return { updated, appended };
}

function mergeAssignments({ content, values }) {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const assigned = new Set();
  const parts = [];
  const pattern = /^([ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)[ \t]*=[ \t]*)/gm;
  let cursor = 0;
  let match;

  while ((match = pattern.exec(content)) !== null) {
    const { end, valueEnd, lineEnd, comment } = assignmentBounds({ content, valueStart: pattern.lastIndex });
    parts.push(content.slice(cursor, match.index));
    parts.push(replaceAssignment({ content, match, values, assigned, bounds: { end, valueEnd, lineEnd, comment }, newline }));
    cursor = end;
    pattern.lastIndex = end;
  }
  parts.push(content.slice(cursor));

  let result = parts.join("");
  const appended = [];
  for (const [key, value] of values) {
    if (!assigned.has(key)) {
      if (result && !result.endsWith("\n")) {
        result += newline;
      }
      result += `${key}=${value}${newline}`;
      appended.push(key);
    }
  }

  return { result, updated: [...assigned], appended };
}

function replaceAssignment({ content, match, values, assigned, bounds, newline }) {
  const key = match[2];
  if (!values.has(key)) {
    return content.slice(match.index, bounds.end);
  }
  if (!assigned.has(key)) {
    assigned.add(key);
    return `${match[1]}${values.get(key)}${content.slice(bounds.valueEnd, bounds.end)}`;
  }
  if (bounds.comment >= 0 && bounds.comment < bounds.lineEnd) {
    return `${content.slice(bounds.comment, bounds.lineEnd).trimEnd()}${newline}`;
  }
  return "";
}

function assignmentBounds({ content, valueStart }) {
  const quote = content[valueStart];
  const quoted = ["'", '"', "`"].includes(quote);
  let afterValue = valueStart;
  if (quoted) {
    const closingQuote = content.indexOf(quote, valueStart + 1);
    if (closingQuote === -1) {
      throw new Error("Fix the unterminated quoted value in the env file before updating it.");
    }
    afterValue = closingQuote + 1;
  }
  const lineBreak = content.indexOf("\n", afterValue);
  const end = lineBreak === -1 ? content.length : lineBreak + 1;
  const lineEnd = end - Number(content[end - 1] === "\n");
  const comment = content.indexOf("#", afterValue);
  if (quoted) {
    return { end, valueEnd: afterValue, lineEnd, comment };
  }
  const rawValueEnd = comment >= 0 && comment < lineEnd ? comment : lineEnd;
  const valueEnd = valueStart + content.slice(valueStart, rawValueEnd).trimEnd().length;
  return { end, valueEnd, lineEnd, comment };
}

function serializeValue({ key, value }) {
  // Node does not escape quote delimiters; test each supported representation instead of changing a secret.
  const candidates = [`'${value}'`, `"${value}"`, `\`${value}\``, value];
  for (const candidate of candidates) {
    const parsed = parseEnv(`${key}=${candidate}`);
    if (parsed[key] === value && Object.keys(parsed).length === 1) {
      return candidate;
    }
  }
  throw new Error(`The value for ${key} cannot roundtrip through Node's env-file format.`);
}
