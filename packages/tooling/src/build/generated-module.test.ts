import { expect, test } from "vitest";
import { generatedModuleSource } from "./generated-module.ts";
import { contentModuleImports } from "./content/imports.ts";
import { configSourceBuildInputs } from "./config-source-inputs.mjs";

test("validates the final ESM bytes and rewrites every selected static and lazy dependency", () => {
  const code = '\uFEFF// 保留 source bytes 🧭\nimport { jsx } from /* retain trivia */ "runtime"; export { helper } from "./helper.js"; export const load = () => import(`./helper.js`);\n';
  const imports = [{ specifier: "runtime", target: "file:///installed/react/jsx-runtime.js" }, { specifier: "./helper.js" }];
  const rewritten = generatedModuleSource({ code, imports });
  expect(rewritten).toBe(code.replace('"runtime"', '"file:///installed/react/jsx-runtime.js"').replace("`./helper.js`", '"./helper.js"'));
  expect(generatedModuleSource({ code: rewritten, imports: imports.map(({ specifier, target }) => ({ specifier: target ?? specifier })) })).toBe(rewritten);
  expect(generatedModuleSource({ code: "export const value = 1;", imports: [] })).toBe("export const value = 1;");
});

test("refuses injected or unknown dependencies and unsupported loader syntax without executing output", () => {
  for (const code of [
    'import "./source.js";', 'export * from "./source.js";', 'void import("./source.js");',
    'const path = "./source.js"; void import(path);', 'void import(`./${name}.js`);',
    'const get = require; get("./source.js");', 'const compile = eval; compile("1");',
    'new Function("return import(\\"./source.js\\")");', 'void import.meta.resolve("./source.js");',
    'export const broken = ;',
  ]) {
    expect(() => generatedModuleSource({ code, imports: [] })).toThrow(/generated-module\./);
  }
  expect(() => generatedModuleSource({ code: 'export * from "./local.js";', imports: [{ specifier: "./sibling.js" }] })).toThrow("unselected-import");
  expect(() => generatedModuleSource({ code: 'import "runtime";', imports: [{ specifier: "runtime" }, { specifier: "runtime" }] })).toThrow("invalid-import-selection");
});

test("earlier validation cannot authorize modified output or a dependency from a different base", () => {
  const selected = [{ specifier: "react/jsx-runtime", target: "file:///installation-a/runtime.js" }];
  const code = generatedModuleSource({ code: 'import { jsx } from "react/jsx-runtime"; export default jsx;', imports: selected });
  for (const addition of ['\nexport * from "file:///repository/source.js";', '\nvoid import("file:///installation-b/runtime.js");']) {
    expect(() => generatedModuleSource({ code: code + addition, imports: [{ specifier: selected[0].target }] })).toThrow("unselected-import");
  }
  // A static import selection is not a certificate for that dependency's own
  // code, and relative spelling retains the actual document/loader base.
  const relative = 'import "./component.js";';
  expect(generatedModuleSource({ code: relative, imports: [{ specifier: "./component.js" }] })).toBe(relative);
});

test("the MDX producer keeps selected author imports distinct from its native JSX runtime", () => {
  const selected = contentModuleImports({ allowedImports: ["./component.tsx", "@site/widgets"] });
  expect(selected.authorImports).toEqual(["./component.tsx", "@site/widgets"]);
  expect(selected.runtimeImports).toEqual([`${selected.jsxImportSource}/jsx-runtime`]);
  const code = `import { jsx } from ${JSON.stringify(selected.runtimeImports[0])}; import Widget from "./component.tsx"; export default Widget;`;
  expect(generatedModuleSource({ code, imports: [...selected.runtimeImports, ...selected.authorImports].map((specifier) => ({ specifier })) })).toBe(code);
  expect(() => generatedModuleSource({ code, imports: selected.runtimeImports.map((specifier) => ({ specifier })) })).toThrow("unselected-import");
});

test("the source adapter build consumes its explicit input and inline virtual dependency plan", () => {
  const definitions = { "process.env": "{}" };
  const plan = configSourceBuildInputs({ entry: "/selected/config/source.ts", definitions });
  expect(plan.vite.define).toBe(definitions);
  expect(plan.vite.configFile).toBe(false);
  expect(plan.vite.envFile).toBe(false);
  expect(plan.vite.build).toMatchObject({ write: false, minify: false, lib: { entry: plan.entry, formats: ["es"] } });
  expect(Object.keys(plan.virtualModules).sort()).toEqual(["cloudflare:workers", "server-only"]);
  for (const code of Object.values(plan.virtualModules)) {
    expect(generatedModuleSource({ code, imports: [] })).toBe(code);
  }
});
