import { describe, expect, it } from "vitest";
import { parseSelectedArguments, selectedFallowConfig } from "./selected.mjs";

describe("selected Fallow inputs", () => {
  it("changes only the explicit program while retaining all native discovery and audit policy", () => {
    const config = {
      entry: ["actual/entry.ts"],
      framework: [{ name: "actual-loader", entryPoints: ["loaded/domain.ts"] }],
      resolve: { conditions: ["worker"] },
      rules: { "unused-exports": "error", "duplicate-exports": "error" },
      ignorePatterns: ["generated/vendor/**"],
      audit: { gate: "new-only" },
    };
    const application = { repoRoot: "/workspace", appRoot: "/workspace/apps/a" };
    const selected = selectedFallowConfig({ config, application });
    expect(selected).toEqual({ ...config, resolve: { conditions: ["worker"], tsconfig: "apps/a/tsconfig.json" } });
    expect(config.resolve).toEqual({ conditions: ["worker"] });
    const other = selectedFallowConfig({ config, application: { ...application, appRoot: "/workspace/apps/b" } });
    expect(other.resolve.tsconfig).toBe("apps/b/tsconfig.json");
    expect(other.entry).toEqual(selected.entry);
    expect(other.framework).toEqual(selected.framework);
    expect(other.rules).toEqual(selected.rules);
    expect(other.audit).toEqual(selected.audit);
  });

  it("rejects an out-of-workspace program instead of selecting an implicit target", () => {
    expect(() => selectedFallowConfig({ config: {}, application: { repoRoot: "/workspace", appRoot: "/elsewhere/app" } })).toThrow("must belong to the workspace");
  });

  it("selects the historical program explicitly while preserving the comparison policy", () => {
    const config = { audit: { gate: "new-only", typeAware: true }, typeAware: { require: "complete" }, resolve: { conditions: ["worker"] } };
    const application = { repoRoot: "/workspace", appRoot: "/workspace/apps/a" };
    const selected = selectedFallowConfig({ config, application, baseTsconfig: "tsconfig.json" });
    expect(selected.audit).toEqual({ ...config.audit, baseTsconfig: "tsconfig.json" });
    expect(selected.typeAware).toEqual(config.typeAware);
    expect(config.audit).toEqual({ gate: "new-only", typeAware: true });
    for (const baseTsconfig of ["", "/workspace/tsconfig.json", "../head/tsconfig.json"]) {
      expect(() => selectedFallowConfig({ config, application, baseTsconfig })).toThrow("relative to its own tree");
    }
  });
  it("carries the complete native namespace declaration without manufacturing roots", () => {
    const config = { entry: ["apps/*/main.ts"], rules: { "unused-exports": "error" }, audit: { gate: "new-only" } };
    const application = { repoRoot: "/workspace", appRoot: "/workspace/apps/a" };
    const programs = ["apps/a/tsconfig.json", "apps/b/tsconfig.json"];
    expect(selectedFallowConfig({ config, application, programs })).toEqual({ ...config, resolve: { tsconfig: programs[0], programs } });
    expect(() => selectedFallowConfig({ config, application, programs: [programs[1]] })).toThrow("declared solution");
  });
  it("preserves all three canonical role annotations without assigning engineering an application namespace", () => {
    const programs = ["apps/a/tsconfig.json", "apps/b/tsconfig.json", "tsconfig.engineering.json"];
    const programContexts = {
      [programs[0]]: { kind: "application", namespace: "apps/a" },
      [programs[1]]: { kind: "application", namespace: "apps/b" },
      [programs[2]]: { kind: "repository" },
    };
    const config = { resolve: { programContexts }, audit: { gate: "new-only" }, typeAware: { require: "complete" } };
    const application = { repoRoot: "/workspace", appRoot: "/workspace/apps/a" };
    expect(selectedFallowConfig({ config, application, programs })).toEqual({ ...config, resolve: { programContexts, tsconfig: programs[0], programs } });
    expect(config.resolve).toEqual({ programContexts });
  });
});

describe("selected launcher command boundary", () => {
  it("separates historical mapping from unchanged native arguments", () => {
    const nativeArgs = ["--base", "main", "--format=json", "--type-aware-require", "complete"];
    for (const mapping of [["--base-tsconfig", "tsconfig.json"], ["--base-tsconfig=tsconfig.json"]]) {
      const argv = ["/tools/fallow", "audit", ...nativeArgs, ...mapping];
      expect(parseSelectedArguments({ argv })).toEqual({ binary: "/tools/fallow", command: "audit", args: nativeArgs, baseTsconfig: "tsconfig.json" });
      expect(argv).toEqual(["/tools/fallow", "audit", ...nativeArgs, ...mapping]);
    }
    for (const command of ["dead-code", "list", "architecture"]) {
      expect(parseSelectedArguments({ argv: ["/tools/fallow", command, "--format=json"] })).toEqual({ binary: "/tools/fallow", command, args: ["--format=json"], baseTsconfig: undefined });
    }
  });

  it("refuses scope overrides and ambiguous or missing historical selections before execution", () => {
    for (const argv of [[], ["relative/fallow", "audit"], ["/tools/fallow", "health"]]) {
      expect(() => parseSelectedArguments({ argv })).toThrow("Usage:");
    }
    for (const override of ["--root", "--root=/other", "--config", "--config=/other.json", "-r/other", "-c/other.json"]) {
      expect(() => parseSelectedArguments({ argv: ["/tools/fallow", "audit", override] })).toThrow("owns --root and --config");
    }
    for (const mapping of [["--base-tsconfig"], ["--base-tsconfig="], ["--base-tsconfig", "--base", "main"]]) {
      expect(() => parseSelectedArguments({ argv: ["/tools/fallow", "audit", ...mapping] })).toThrow("program path");
    }
    for (const argv of [["/tools/fallow", "list", "--base-tsconfig=tsconfig.json"], ["/tools/fallow", "audit", "--base-tsconfig=tsconfig.json", "--base-tsconfig", "other.json"]]) {
      expect(() => parseSelectedArguments({ argv })).toThrow("exactly once to audit");
    }
  });
});
