import { globSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { afterEach, beforeAll, describe, expect, test } from "vitest";
import { resolveApplicationContext } from "../../packages/tooling/src/application/context.mjs";
import { browserGraph } from "./browser-graph.mjs";

const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("selected application browser composition", () => {
  const graphs = new Map();

  beforeAll(() => {
    const context = resolveApplicationContext();
    // Cold source discovery belongs to this fixture, independently of assertion order.
    for (const target of ["client", "admin"]) {
      const entry = join(context.appRoot, target, "src/app.tsx");
      const browser = browserGraph({ entry, context });
      const dev = browserGraph({ entry: join(context.appRoot, target, "dev/main.tsx"), context });
      const host = browserGraph({ entry: hostRoute({ hostRoot: context.hostRoot, target }), context, enforceBrowser: false });
      graphs.set(target, { entry, browser, dev, host });
    }
  });

  test.each(["client", "admin"])("%s dev and Host route resolve the same pure React application entry", (target) => {
    const { entry, browser, dev, host } = graphs.get(target);
    expect(browser.violations).toEqual([]);
    expect(dev.violations).toEqual([]);
    expect(dev.files.has(entry)).toBe(true);
    expect(host.files.has(entry)).toBe(true);
  });
});

function hostRoute({ hostRoot, target }) {
  const appRouter = join(hostRoot, "src/app");
  const segments = target === "client" ? ["dashboard", "workspace"] : ["admin"];
  const pages = globSync("**/page.tsx", { cwd: appRouter }).filter((file) => {
    const [surface, catchAll] = file.split(sep).slice(-3);
    return segments.includes(surface) && /^\[\[\.\.\.[^\]]+\]\]$/u.test(catchAll);
  });
  expect(pages, `Expected one native ${target} workspace route beneath ${appRouter}`).toHaveLength(1);
  return join(appRouter, pages[0]);
}

test("the browser closure follows transitive value exports and lazy imports while erasing types", () => {
  const root = mkdtempSync(join(tmpdir(), "xsaas-browser-graph-"));
  roots.push(root);
  mkdirSync(join(root, "apps/fixture/client/src"), { recursive: true });
  mkdirSync(join(root, "packages"));
  writeFileSync(join(root, "apps/fixture/package.json"), JSON.stringify({ type: "module", xsaas: { id: "fixture" } }));
  const entry = join(root, "apps/fixture/client/src/app.tsx");
  writeFileSync(entry, 'import type {Secret} from "./secret"; export {value} from "./middle"; export const load=()=>import("./lazy");');
  writeFileSync(join(root, "apps/fixture/client/src/middle.ts"), 'export {value} from "./secret";');
  writeFileSync(join(root, "apps/fixture/client/src/secret.ts"), 'import "server-only"; export const value=1; export interface Secret {}');
  writeFileSync(join(root, "apps/fixture/client/src/lazy.ts"), 'import {headers} from "next/headers"; export {headers};');
  const context = resolveApplicationContext({ root, app: "fixture" });
  const graph = browserGraph({ entry, context });
  expect(graph.violations).toEqual(expect.arrayContaining([expect.stringContaining("server-only"), expect.stringContaining("next/headers")]));
  writeFileSync(entry, 'import type {Secret} from "./secret"; export const value=1;');
  expect(browserGraph({ entry, context }).violations).toEqual([]);
});
