/** @aiPurpose Share structured setup outcomes and localization with browser and CLI consumers. */
import { setupReportMessages } from "./report-messages.ts";
import { isAdministratorCode, type AdministratorInspection } from "./admin-model.ts";
import type { SetupTarget } from "./contracts.ts";

const INPUT_PROBLEMS = new WeakMap<Error, string>();

export function setupInputError(problem: string): Error {
  const error = new Error(problem);
  INPUT_PROBLEMS.set(error, problem);
  return error;
}

export function setupInputProblem(error: unknown): string | undefined {
  return error instanceof Error ? INPUT_PROBLEMS.get(error) : undefined;
}

export interface SetupFinding {
  id: string;
  code: SetupFindingCode;
  kind: "manual" | "automatic" | "notice";
  status: "pending" | "complete" | "info";
  // Arguments are explicitly selected nonsecret names, counts and public target metadata.
  args: Record<string, string | number | boolean>;
}

export interface SetupReport {
  version: 1;
  phase: "check" | "apply";
  status: "running" | "ready" | "incomplete" | "failed" | "cancelled";
  target?: SetupTarget;
  administrator?: Pick<AdministratorInspection, "status" | "code" | "needsPassword" | "email">;
  findings: SetupFinding[];
}

export type SetupLocale = "en" | "zh" | "es";
export type SetupFindingCode = keyof typeof setupReportMessages.en.findings;

/** @aiPurpose Construct stable semantic findings. @aiUsage Supply only selected public metadata and configuration names in args. */
export function setupFinding({ code, kind = "notice", status, args = {}, id }: {
  code: SetupFindingCode;
  kind?: SetupFinding["kind"];
  status?: SetupFinding["status"];
  args?: SetupFinding["args"];
  id?: string;
}): SetupFinding {
  return { id: id ?? `${code}:${args.name ?? args.product ?? ""}`, code, kind, status: status ?? (kind === "notice" ? "info" : "pending"), args };
}

/** @aiPurpose Localize one finding without provider execution. @aiUsage Reuse the same finding after a UI locale change. */
export function formatSetupFinding({ finding, locale }: { finding: SetupFinding; locale: SetupLocale }): string {
  return setupReportMessages[locale].findings[finding.code].replace(/\{(\w+)\}/g, (_match, key: string) => String(finding.args[key] ?? ""));
}

/** @aiPurpose Render grouped findings and the observed outcome. @aiUsage CLI consumers retain the separate technical stream. */
export function formatSetupReport({ report, locale }: { report: SetupReport; locale: SetupLocale }): string {
  const messages = setupReportMessages[locale];
  const lines = [messages.status[report.status]];
  for (const kind of ["manual", "automatic", "notice"] as const) {
    const findings = report.findings.filter((finding) => finding.kind === kind);
    if (findings.length > 0) {
      lines.push("", messages.groups[kind], ...findings.map((finding) => `  - [${messages.findingStatus[finding.status]}] ${formatSetupFinding({ finding, locale })}`));
    }
  }
  if (report.status === "incomplete") {
    lines.push("", messages.next);
  }
  return lines.join("\n");
}

/** @aiPurpose Resolve explicit CLI language with an English default. @aiUsage Invalid choices fail before provider discovery. */
export function resolveSetupLocale(value?: string): SetupLocale {
  if (value === undefined || value === "en" || value === "zh" || value === "es") {
    return value ?? "en";
  }
  throw new Error("--language must be en, zh or es.");
}

/** @aiPurpose Validate and project a report from the internal JSON pipe. @aiUsage Reject invalid snapshots and retain the previous valid report. */
export function parseSetupReport(value: unknown): SetupReport | undefined {
  if (!isRecord(value) || value.version !== 1 || !["check", "apply"].includes(String(value.phase)) || !["running", "ready", "incomplete", "failed", "cancelled"].includes(String(value.status))) {
    return undefined;
  }
  if (!Array.isArray(value.findings) || value.findings.length > 500 || !value.findings.every(isFinding)) {
    return undefined;
  }
  const findings = value.findings.map((finding) => ({ id: finding.id, code: finding.code, kind: finding.kind, status: finding.status, args: { ...finding.args } }));
  const report: SetupReport = { version: 1, phase: value.phase as SetupReport["phase"], status: value.status as SetupReport["status"], findings };
  if (value.target !== undefined) {
    const target = value.target;
    if (!isRecord(target) || ![target.projectName, target.hostname, target.repository, target.email].every(isSafeText)) {
      return undefined;
    }
    report.target = { projectName: String(target.projectName), hostname: String(target.hostname), repository: String(target.repository), email: String(target.email) };
  }
  if (value.administrator !== undefined) {
    const admin = value.administrator;
    if (!isRecord(admin) || !["ready", "create", "promote", "blocked", "unknown"].includes(String(admin.status)) || !isAdministratorCode(admin.code) || typeof admin.needsPassword !== "boolean" || admin.needsPassword !== (admin.status === "create") || (admin.email !== undefined && !isSafeText(admin.email))) {
      return undefined;
    }
    report.administrator = { status: admin.status as AdministratorInspection["status"], code: admin.code, needsPassword: admin.needsPassword, ...(admin.email === undefined ? {} : { email: admin.email }) };
  }
  return report;
}

function isFinding(value: unknown): value is SetupFinding {
  return isRecord(value) && isSafeText(value.id) && typeof value.code === "string" && Object.hasOwn(setupReportMessages.en.findings, value.code)
    && ["manual", "automatic", "notice"].includes(String(value.kind)) && ["pending", "complete", "info"].includes(String(value.status))
    && isRecord(value.args) && Object.entries(value.args).every(([key, argument]) =>
      ["name", "names", "product", "permission", "reason", "status", "codes", "hostname", "origin", "redirectUri", "code", "count", "problem"].includes(key)
      && (isSafeText(argument) || typeof argument === "boolean" || (typeof argument === "number" && Number.isFinite(argument))));
}

function isSafeText(value: unknown): value is string {
  return typeof value === "string" && value.length <= 4096 && !/[\u0000-\u001f\u007f]/u.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
