import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { isAdministratorDiagnosticCode, type AdministratorDiagnosticCode } from "./admin-diagnostics.ts";

const ACCOUNT_CODES = ["ready", "create", "promote", "invalid-email", "email-required", "ambiguous-email", "bootstrap-closed", "account-ineligible", "recovery-required", "bootstrap-unconfirmed", "password-required"] as const;
export type AdministratorCode = AdministratorDiagnosticCode | (typeof ACCOUNT_CODES)[number];

export function isAdministratorCode(value: unknown): value is AdministratorCode {
  return isAdministratorDiagnosticCode(value) || (typeof value === "string" && (ACCOUNT_CODES as readonly string[]).includes(value));
}

export interface AdministratorInspection {
  status: "ready" | "create" | "promote" | "blocked" | "unknown";
  code: AdministratorCode;
  email?: string;
  userId?: string;
  needsPassword: boolean;
  messages: string[];
  manualActions: string[];
}

interface AdministratorState {
  email?: string;
  hasAdministrator: boolean;
  hasUsableAdministrator: boolean;
  targets: { id: string; role: string; eligible: number }[];
}

export function decideAdministrator({ email, hasAdministrator, hasUsableAdministrator, targets }: AdministratorState): AdministratorInspection {
  if (targets.length > 1) {
    return inspection({ status: "blocked", code: "ambiguous-email", email, manualActions: ["The administrator email matches multiple accounts ignoring case. Resolve the ambiguous identity before rerunning setup."] });
  }
  const target = targets[0];
  if (hasAdministrator) {
    if (hasUsableAdministrator && (!email || (target?.role === ROLES_ENUM.ADMIN && target.eligible === 1))) {
      return inspection({ status: "ready", email, messages: ["A verified, unbanned platform administrator with a login method already exists. Initial administrator setup is complete."] });
    }
    return inspection({ status: "blocked", code: hasUsableAdministrator ? "bootstrap-closed" : "recovery-required", email, manualActions: [
      hasUsableAdministrator
        ? "An administrator already exists; initial bootstrap is closed for other accounts. Sign in with the existing administrator to manage staff."
        : "An administrator already exists but usable administrator access could not be established. Recover that account through the application's existing authentication and staff procedures; setup cannot reset credentials or grant another administrator.",
    ] });
  }
  if (!email) {
    return inspection({ status: "blocked", code: "email-required", manualActions: ["No platform administrator exists. Supply --admin-email or SETUP_ADMIN_EMAIL for the intended operator, separately from the notification reply-to email."] });
  }
  if (!target) {
    return inspection({ status: "create", email, messages: ["No administrator exists. Setup will create the selected operator with verified email and an explicitly supplied password." ] });
  }
  if (target.role !== ROLES_ENUM.USER || target.eligible !== 1) {
    return inspection({ status: "blocked", code: "account-ineligible", email, manualActions: ["The selected existing account must be an ordinary, verified, unbanned user with a supported login method. Resolve its account status through existing application procedures before rerunning setup; credentials and email verification will be preserved."] });
  }
  return inspection({ status: "promote", email, userId: target.id, messages: ["No administrator exists. Setup will promote the selected verified, unbanned account while preserving its login methods. Sign out and sign in again afterward to refresh the cached session role."] });
}

export function inspection({ status, code, email, userId, messages = [], manualActions = [] }: {
  status: AdministratorInspection["status"];
  code?: AdministratorCode;
  email?: string;
  userId?: string;
  messages?: string[];
  manualActions?: string[];
}): AdministratorInspection {
  return { status, code: code ?? (status === "blocked" ? "bootstrap-unconfirmed" : status === "unknown" ? "inspection-failed" : status), email, userId, needsPassword: status === "create", messages, manualActions };
}

export function completeAdministrator({ current, verified, applied }: {
  current: AdministratorInspection;
  verified: AdministratorInspection;
  applied: boolean;
}): AdministratorInspection {
  if (verified.status !== "ready") {
    return inspection({
      status: verified.status === "unknown" ? "unknown" : "blocked", code: verified.status === "unknown" ? verified.code : "bootstrap-unconfirmed", email: current.email,
      messages: [verified.status === "unknown"
        ? "Administrator bootstrap could not be verified and may already have completed. Rerun setup --check before retrying."
        : "Administrator bootstrap did not establish access for the selected operator."],
      manualActions: verified.manualActions.length ? verified.manualActions : ["The account state changed during setup. Rerun setup --check and resolve the selected account before retrying."],
    });
  }
  if (!applied) {
    return inspection({ status: "ready", email: current.email, messages: ["Another setup attempt established the initial administrator. Credentials were preserved; use that account's original login methods and sign in again to refresh the cached session role."] });
  }
  return inspection({ status: "ready", email: current.email, messages: [
    current.status === "create"
      ? "Initial platform administrator is ready. Sign in using the selected email and the supplied password."
      : "Initial platform administrator is ready with the account's existing login methods. Sign out and sign in again to refresh the cached session role.",
  ] });
}
