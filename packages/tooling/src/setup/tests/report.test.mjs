import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveApplicationContext } from "../../application/context.mjs";
import { applicationEnvironment } from "../../application/launcher.mjs";
import { describe, expect, test } from "vitest";
import { formatSetupFinding, formatSetupReport, parseSetupReport, resolveSetupLocale, setupFinding } from "../report.ts";
import { setupReportMessages } from "../report-messages.ts";

const CLI_TIMEOUT_MS = 15_000;

describe("shared setup reports", () => {
  test("the same stable findings can be rendered in all three languages", () => {
    const finding = setupFinding({ code: "queue.metadata", kind: "automatic" });
    const report = { version: 1, phase: "check", status: "incomplete", findings: [finding] };
    const outputs = ["en", "zh", "es"].map((locale) => formatSetupReport({ report, locale }));
    expect(new Set(outputs).size).toBe(3);
    expect(outputs[0]).toContain("admin resource directory");
    expect(outputs[1]).toContain("管理后台的资源目录");
    expect(outputs[2]).toContain("no invente los ID");
    for (const locale of ["en", "zh", "es"]) {
      expect(Object.keys(setupReportMessages[locale].findings)).toEqual(Object.keys(setupReportMessages.en.findings));
      for (const code of Object.keys(setupReportMessages.en.findings)) {
        expect(formatSetupFinding({ finding: setupFinding({ code, args: { name: "SAMPLE_VARIABLE", product: "D1", count: 1 } }), locale })).not.toMatch(/\{\w+\}|undefined/);
      }
    }
  });

  test("transport validates native codes and password admission and strips unknown fields", () => {
    const report = { version: 1, phase: "check", status: "incomplete", target: { projectName: "sample", hostname: "sample.example", repository: "owner/sample", email: "operator@example.test", env: "private-sentinel" }, administrator: { status: "unknown", code: "schema-missing", needsPassword: false, userId: "private-sentinel" }, findings: [{ ...setupFinding({ code: "admin.unknown", kind: "manual", args: { code: "schema-missing" } }), raw: "private-sentinel" }], env: "private-sentinel" };
    expect(JSON.stringify(parseSetupReport(report))).not.toContain("private-sentinel");
    expect(parseSetupReport({ ...report, administrator: { ...report.administrator, needsPassword: true } })).toBeUndefined();
    expect(parseSetupReport({ ...report, administrator: { ...report.administrator, code: "arbitrary-copy" } })).toBeUndefined();
    expect(parseSetupReport({ ...report, findings: [{ ...report.findings[0], code: "arbitrary-copy" }] })).toBeUndefined();
    expect(parseSetupReport({ ...report, findings: [{ ...report.findings[0], args: { secret: "private-sentinel" } }] })).toBeUndefined();
    expect(parseSetupReport({ ...report, findings: [{ ...report.findings[0], args: { name: "a\nb" } }] })).toBeUndefined();
    expect(parseSetupReport({ ...report, findings: Array(501).fill(report.findings[0]) })).toBeUndefined();
    expect(parseSetupReport(null)).toBeUndefined();
  });

  test("Google connectivity and optional Images have separate actionable severity", () => {
    const network = setupFinding({ code: "google.network", kind: "manual" });
    const images = setupFinding({ code: "images.optional" });
    expect(network.kind).toBe("manual");
    expect(images.kind).toBe("notice");
    expect(formatSetupFinding({ finding: network, locale: "zh" })).toContain("不代表回调地址有误");
    expect(formatSetupFinding({ finding: images, locale: "es" })).toContain("opcional");
    expect(resolveSetupLocale()).toBe("en");
    expect(() => resolveSetupLocale("fr")).toThrow("--language");
  });

  test("safe input diagnostics survive the native report transport", () => {
    const finding = setupFinding({ code: "setup.input", kind: "manual", args: { problem: "Select FEATURE_TURNSTILE_ENABLED=true or false." } });
    const report = { version: 1, phase: "check", status: "failed", findings: [finding] };
    expect(parseSetupReport(report)?.findings).toEqual([finding]);
    expect(formatSetupReport({ report, locale: "en" })).toContain(finding.args.problem);
    expect(parseSetupReport({ ...report, findings: [{ ...finding, args: { problem: "invalid\ninput" } }] })).toBeUndefined();
  });

  test("fd3 is explicit NDJSON and invalid input never reaches provider discovery", () => {
    const application = resolveApplicationContext();
    const args = ["--conditions=react-server", fileURLToPath(new URL("../index.ts", import.meta.url)), "--language", "fr", "--check"];
    // Environment bootstrap has its own settings.test.mjs fixture; this child tests reporting without private workspace inputs.
    const environment = applicationEnvironment({ context: application, env: { ...process.env, SETUP_INTERNAL_PROXY_BOOTSTRAPPED: "1" } });
    const result = spawnSync(process.execPath, args, { cwd: application.repoRoot, env: { ...environment, SETUP_UI_REPORT_FD: "3" }, stdio: ["ignore", "pipe", "pipe", "pipe"], encoding: "utf8", timeout: CLI_TIMEOUT_MS });
    expect(result.status).toBe(1);
    const records = result.output[3].trim().split("\n").map((line) => parseSetupReport(JSON.parse(line)));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ version: 1, phase: "check", status: "failed" });
    const disabled = spawnSync(process.execPath, args, { cwd: application.repoRoot, env: { ...environment, SETUP_UI_REPORT_FD: "" }, stdio: ["ignore", "pipe", "pipe", "pipe"], encoding: "utf8", timeout: CLI_TIMEOUT_MS });
    expect(disabled.status).toBe(1);
    expect(disabled.output[3]).toBe("");
  }, CLI_TIMEOUT_MS * 2);
});
