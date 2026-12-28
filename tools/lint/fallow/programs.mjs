import { posix } from "node:path";
import { parse } from "jsonc-parser";

/** Read program ownership from the actual snapshot, including the old single program. */
export function snapshotPrograms({ readFile }) {
  const source = readFile("tsconfig.json");
  if (source === null) {
    throw new Error("The snapshot has no root TypeScript program.");
  }
  const root = parseProgram(source);
  let programs;
  if (Array.isArray(root.references) && root.references.length > 0) {
    programs = root.references.map((reference) => {
      if (!reference || typeof reference.path !== "string") {
        throw new Error("Each solution reference must name its actual program.");
      }
      const path = reference.path;
      if (!path || posix.isAbsolute(path) || path.includes("\\") || path.split("/").includes("..")) {
        throw new Error("Program references must stay within their own snapshot.");
      }
      return posix.normalize(path.endsWith(".json") ? path : `${path.replace(/\/$/u, "")}/tsconfig.json`);
    });
  } else {
    const standalone = root.references === undefined || (Array.isArray(root.references) && root.references.length === 0);
    const compilerOptions = root.compilerOptions && typeof root.compilerOptions === "object" && !Array.isArray(root.compilerOptions);
    const sourceInputs = [root.include, root.files].some((entries) => Array.isArray(entries) && entries.length > 0);
    if (!standalone || !compilerOptions || !sourceInputs) {
      throw new Error("The snapshot is neither a declared solution nor a recognized standalone TypeScript program.");
    }
    programs = ["tsconfig.json"];
  }
  if (new Set(programs).size !== programs.length) {
    throw new Error("The solution declares the same program more than once.");
  }
  for (const program of programs) {
    const body = readFile(program);
    if (body === null) {
      throw new Error(`The declared program does not exist in its own snapshot: ${program}`);
    }
    parseProgram(body);
  }
  return programs.sort();
}

function parseProgram(source) {
  const errors = [];
  const config = parse(source, errors);
  if (errors.length > 0 || !config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("The TypeScript program is not a valid JSONC object.");
  }
  return config;
}
