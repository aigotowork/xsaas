import { describe, expect, it } from "vitest";
import { snapshotPrograms } from "./programs.mjs";

const selected = ["apps/a/tsconfig.json", "apps/b/tsconfig.json"];
const solution = JSON.stringify({ files: [], references: selected.map((path) => ({ path })) });
function snapshot(files) {
  return snapshotPrograms({ readFile: (path) => files[path] ?? null });
}

describe("actual snapshot program ownership", () => {
  it("covers every declared application and normalizes native reference paths", () => {
    expect(snapshot({ "tsconfig.json": solution, [selected[0]]: "{}", [selected[1]]: "{}" })).toEqual(selected);
    expect(snapshot({ "tsconfig.json": '{"references":[{"path":"./apps/a"}]}', [selected[0]]: "{}" })).toEqual([selected[0]]);
  });
  it("reads the old standalone root once without borrowing any head program", () => {
    expect(snapshot({ "tsconfig.json": '{"compilerOptions":{},"include":["src/**/*.ts"]}' })).toEqual(["tsconfig.json"]);
  });
  it("rejects missing, invalid, duplicate, escaping and unknown program shapes", () => {
    for (const files of [{}, { "tsconfig.json": "{" }, { "tsconfig.json": solution, [selected[0]]: "{}" }, { "tsconfig.json": '{"references":[{"path":"../head"}]}' }, { "tsconfig.json": '{"references":[{"path":"apps/a"},{"path":"apps/a/tsconfig.json"}]}', [selected[0]]: "{}" }, { "tsconfig.json": '{"files":[]}' }, { "tsconfig.json": '{"compilerOptions":{}}' }]) {
      expect(() => snapshot(files)).toThrow();
    }
  });
});
