/** Safe administrator failure vocabulary; provider text is inspected only, never retained. */
export type AdministratorDiagnosticCode = keyof typeof NEXT_STEPS;

const NEXT_STEPS = {
  "database-unavailable": "The selected project's D1 database is not prepared or could not be found. Verify the selected Cloudflare account and database binding, then review resource preparation before retrying.",
  "database-permission": "Check D1 permissions for the selected Cloudflare account and database. Use an authorized Wrangler login or API token, then rerun setup --check.",
  "schema-missing": "The authentication schema is missing a required table or column. Review the selected database's migration status with wrangler d1 migrations list <database> --remote; authorize and apply existing migrations before retrying. Inspection does not apply migrations.",
  "query-transport": "D1 rejected the administrator query or batch transport. Check that the setup D1 adapter uses the supported batch format and bound parameters, then retry inspection.",
  "result-shape": "D1 returned an unexpected query result. Check the setup query adapter and response format; do not infer that the database has no administrator.",
  network: "The Cloudflare request failed, timed out, or reached an unavailable gateway. Check connectivity, DNS, TLS and HTTP_PROXY / HTTPS_PROXY / NO_PROXY, then retry inspection.",
  "inspection-failed": "The database could not be inspected safely. Review Cloudflare authentication, D1 access, migration status and local transport configuration, then rerun setup --check.",
};

export function isAdministratorDiagnosticCode(value: unknown): value is AdministratorDiagnosticCode {
  return typeof value === "string" && Object.hasOwn(NEXT_STEPS, value);
}

export function diagnoseAdministratorFailure(error: unknown): AdministratorDiagnosticCode {
  if (!isAdministratorFailure(error)) {
    return "inspection-failed";
  }
  if ("administratorCode" in error && isAdministratorDiagnosticCode(error.administratorCode)) {
    return error.administratorCode;
  }
  return diagnoseAdministratorTransport(error) ?? diagnoseAdministratorMessage(error);
}

function isAdministratorFailure(error: unknown): error is AdministratorFailure {
  return Boolean(error) && typeof error === "object";
}

function diagnoseAdministratorTransport(error: AdministratorFailure): AdministratorDiagnosticCode | undefined {
  const status = "status" in error ? error.status : undefined;
  const codes = "codes" in error && Array.isArray(error.codes) ? error.codes : [];
  if (status === 401 || status === 403 || codes.includes(10000) || codes.includes(9109)) {
    return "database-permission";
  }
  if (status === 404) {
    return "database-unavailable";
  }
  if (status === 0 || status === 408 || status === 429 || (typeof status === "number" && status >= 500)) {
    return "network";
  }
  return undefined;
}

function diagnoseAdministratorMessage(error: AdministratorFailure): AdministratorDiagnosticCode {
  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  if (/no such (?:table|column)|has no column named|schema.*(?:missing|not found)/i.test(message)) {
    return "schema-missing";
  }
  if (/not prepared|database.*(?:not found|does not exist)/i.test(message)) {
    return "database-unavailable";
  }
  if (/invalid-d1-query-response|unexpected.*result|invalid.*(?:json|response)/i.test(message)) {
    return "result-shape";
  }
  if (/syntax error|SQLITE_ERROR|invalid.*(?:batch|query)|unsupported.*(?:batch|query)|bind.*parameter|(?:missing|required).*sql|sql.*(?:missing|required)/i.test(message)) {
    return "query-transport";
  }
  if (/fetch failed|network|proxy|ECONN|ENOTFOUND|ETIMEDOUT|TLS|certificate/i.test(message)
    || ("name" in error && (error.name === "TimeoutError" || error.name === "AbortError"))) {
    return "network";
  }
  return "inspection-failed";
}

export function administratorDiagnosticMessage(code: AdministratorDiagnosticCode): string {
  return `Administrator inspection [${code}]: ${NEXT_STEPS[code]} Provider details and bound values were withheld.`;
}

export function administratorDatabaseError(code: AdministratorDiagnosticCode): Error & { administratorCode: AdministratorDiagnosticCode } {
  return Object.assign(new Error(administratorDiagnosticMessage(code)), { administratorCode: code });
}

interface AdministratorFailure {
  administratorCode?: unknown;
  status?: unknown;
  codes?: unknown;
  message?: unknown;
  name?: unknown;
}
