/** @aiPurpose Narrow opt-in Storybook discovery to validated literal files before native indexing. */
import { realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
const STORY_SOURCE = /^(?:packages\/[^/]+\/src\/|apps\/[^/]+\/(?:host|client|admin)\/src\/)/;
const { escapePath } = createRequire(import.meta.resolve("vite"))("tinyglobby");

/** @aiPurpose Name the child-process-only exact discovery input. @aiUsage The native test runner sets JSON without persisting project configuration. */
export const STORYBOOK_SELECTION_ENV = "XSAAS_STORYBOOK_TEST_FILES";

/** @aiPurpose Validate literal story files without expanding filters or allowing paths outside src. @aiUsage Share this contract between the runner and the Storybook host.
 * @param {{ files: unknown, root?: string }} options
 * @returns {string[]}
 */
export function validateStoryFiles({ files, root = projectRoot }) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error("Storybook exact selection must be a nonempty array of story file paths");
  }
  const base = realpathSync(root);
  const selected = new Set();
  return files.map((filename) => {
    if (typeof filename !== "string" || !STORY_SOURCE.test(filename) || isAbsolute(filename)
      || filename.includes("\\") || /[*?{}!|]/.test(filename) || !/\.stories\.tsx?$/.test(filename)
      || filename.split("/").some((segment) => segment === "" || segment === "." || segment === "..")) {
      throw new Error(`Expected an explicit workspace source *.stories.ts(x) path, received ${String(filename)}`);
    }
    const absolute = resolve(base, filename);
    let actual;
    try {
      actual = realpathSync(absolute);
      if (!statSync(actual).isFile()) {
        throw new Error("not a regular file");
      }
    } catch (error) {
      throw new Error(`Storybook selected story is not an existing regular file: ${filename}`, { cause: error });
    }
    const canonical = relative(base, actual).split(sep).join("/");
    if (!STORY_SOURCE.test(canonical) || !/\.stories\.tsx?$/.test(canonical)) {
      throw new Error(`Storybook selected story resolves outside workspace source stories: ${filename}`);
    }
    if (selected.has(canonical)) {
      throw new Error(`Duplicate Storybook selected story: ${filename}`);
    }
    selected.add(canonical);
    return canonical;
  });
}

/** @aiPurpose Keep full discovery by default and opt into exact native patterns only for validated JSON. @aiUsage The same .storybook configDir, preview and native indexers remain active.
 * @param {{ selectionJson?: string, root?: string, app?: string }} options
 * @returns {string[]}
 */
export function storybookStories({ selectionJson, root = projectRoot, app = process.env.XSAAS_APP }) {
  if (selectionJson === undefined) {
    if (!app || !/^[a-z][a-z0-9-]*$/.test(app)) {
      throw new Error("Storybook discovery requires an explicit application target");
    }
    return ["../../packages/*/src/**/*.mdx", "../../packages/*/src/**/*.stories.@(ts|tsx)", `../../apps/${app}/{host,client,admin}/src/**/*.mdx`, `../../apps/${app}/{host,client,admin}/src/**/*.stories.@(ts|tsx)`];
  }
  let files;
  try {
    files = JSON.parse(selectionJson);
  } catch (error) {
    throw new Error(`${STORYBOOK_SELECTION_ENV} must contain a JSON array of exact story files`, { cause: error });
  }
  return validateStoryFiles({ files, root }).map((filename) => {
    // Storybook normalizes backslashes as path separators. Single-character classes retain
    // the installed glob helper's literal escaping through that native normalization.
    return escapePath(`../../${filename}`).replace(/\\(.)/g, "[$1]");
  });
}
