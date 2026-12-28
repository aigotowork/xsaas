/** @aiPurpose Present CLI plans, results and native report findings without performing setup effects. */
import type { SetupTarget } from "./contracts.ts";
import type { AdministratorInspection } from "./admin-model.ts";
import { setupFinding, type SetupFinding, type SetupReport } from "./report.ts";
import { SETUP_COMMAND } from "./config.ts";
import { resolveApplicationContext } from "../application/context.mjs";

const APPLICATION = resolveApplicationContext();

/** @aiPurpose Describe native setup options, modes and exit codes.
 * @aiUsage Print for help before inspecting configuration or authenticating.
 */
export const HELP = `Prepare this template's Cloudflare resources and GitHub Actions configuration.

Usage: ${SETUP_COMMAND} [options]

  --check                 Inspect only; do not change resources or project files.
  --yes                   Apply the resolved target without interactive prompts.
  --project NAME          Resource prefix; defaults to SETUP_PROJECT or xsaas.projectName.
  --domain HOST           Production hostname; defaults to SETUP_DOMAIN or custom domain.
  --repo OWNER/REPO       GitHub repository; current project link or login/new-project.
  --email ADDRESS         Reply-to address; defaults to SETUP_EMAIL or Wrangler config.
  --admin-email ADDRESS   First platform administrator; separate from reply-to.
  --stripe / --no-stripe  Prepare or skip Stripe test resources; overrides SETUP_STRIPE.
  --language en|zh|es     Finding language; defaults to English.
  --google-client FILE    OAuth JSON; defaults to SETUP_GOOGLE_CLIENT or one local client file.
  -h, --help              Show help without configuration or authentication.

Run without flags for a guided target/plan confirmation and hidden credential input.
--check and --yes never prompt. Secrets come from the environment or ignored .env.
Explicit options override SETUP_* environment values, then existing project values.

Examples:
  ${SETUP_COMMAND} --check
  ${SETUP_COMMAND} --project my-app --domain my-app.example.com --repo me/my-app
  ${SETUP_COMMAND} --yes --project my-app --domain my-app.example.com --repo me/my-app --admin-email admin@example.com

A fresh --yes setup also needs SETUP_ADMIN_PASSWORD through the environment or ignored .env.

Exit codes: 0 ready; 1 invalid input or operation failure; 2 manual prerequisites remain.
After editing the selected host's .env: run ${SETUP_COMMAND} to apply, then ${SETUP_COMMAND} --check to verify.
--check returning 2 means incomplete setup, not a crash; pnpm still prints ELIFECYCLE.
Setup prepares the first administrator; it never imports development seed users,
resets existing credentials, commits, pushes, deploys app code, or generates API tokens.
Guide: docs/setup.md
Deployment feature switches: FEATURE_GOOGLE_LOGIN_ENABLED, FEATURE_TURNSTILE_ENABLED,
FEATURE_BILLING_CHECKOUT_ENABLED, FEATURE_CMS_ENABLED (default true), and
FEATURE_SEO_INDEXING_ENABLED (default false). Values accept true/false. Set in .env, apply setup,
then deploy through GitHub Actions. Disabling checkout preserves billing settlement.
Environment reference: apps/${APPLICATION.id}/host/.env.example
(pnpm app --app ${APPLICATION.id} config:generate / pnpm app --app ${APPLICATION.id} config:check).
Bindings select resource preparation; FEATURE_TURNSTILE_ENABLED must explicitly be true/false.
Stripe preparation requires the selected application's xsaas.billingCatalog=true.
Analytics defaults off. Supplied FEATURE_ANALYTICS_ENABLED, GOOGLE_ANALYTICS_MEASUREMENT_ID
and optional numeric GOOGLE_ANALYTICS_PROPERTY_ID sync to Wrangler vars only, on apply.
Browser-only is supported; GOOGLE_ANALYTICS_API_SECRET requires manual Worker secret provisioning.
Configuration readiness never proves Google ingestion. Guide: docs/analytics/setup.md.
Note: --project changes resource identity within this application; it does not select or create an app.
`;

/** @aiPurpose Present the inspected plan and its effects before confirmation.
 * @aiUsage Pass only the plan fields used for presentation and the selected CLI log stream.
 */
export function printSetupPlan(context: SetupPlan): void {
  const { log } = context;
  log("\nPlan: create or reuse the named Worker and the resources selected above from this host's declared bindings and explicit Turnstile choice; prepare Stripe test resources only for a selected billing catalog. Update selected project bindings, apply existing D1 migrations, prepare the first administrator, sync app-scoped GitHub variables and Worker secrets. Secret synchronization changes the named Worker's runtime configuration. Application code deployment remains the GitHub workflow's job.");
  if (context.analytics.workerVariableNames.length > 0) {
    log(`  Analytics nonsecret variables to retain in local .env and Wrangler vars: ${context.analytics.workerVariableNames.join(", ")}. They take effect on the next deployment; no Analytics variables or secrets are sent to GitHub Actions.`);
  }
  log("  Analytics MP secret is manual-only and excluded from Worker secret synchronization. Setup creates no Google resources and does not validate ingestion. Browser-only collection is valid; collection remains off unless FEATURE_ANALYTICS_ENABLED is explicitly true.");
  if (context.administrator.email) {
    log(`  Initial administrator identity: ${context.administrator.email}. Existing administrator credentials are preserved.`);
  }
  if (Object.keys(context.reset.env).length > 0) {
    log("  Switching project names clears inherited Stripe resource IDs/webhook secrets, Turnstile settings and local Analytics IDs/MP secret; Analytics collection is reset off in local .env and Wrangler vars. Initialize the new project before re-entering its Analytics configuration. Remote secrets are not deleted. Reusable application API keys and Google sign-in credentials are retained.");
  }
}

/** @aiPurpose Present the resolved project identity and production target.
 * @aiUsage Call after target validation with the selected CLI log stream.
 */
export function printTarget({ target, log }: { target: SetupTarget; log: SetupLog }): void {
  log(`\nProject: ${target.projectName}\nSite: https://${target.hostname}\nGitHub: ${target.repository}\nReply-to: ${target.email}\n`);
}

/** @aiPurpose Present deduplicated manual prerequisites or configured readiness.
 * @aiUsage Pass existing provider messages without credential values.
 */
export function printManualActions({ actions, log }: { actions: string[]; log: SetupLog }): void {
  if (actions.length === 0) {
    log("\nAll inspected prerequisites are configured.");
    return;
  }
  log("\nRemaining setup actions:");
  for (const action of new Set(actions)) {
    log(`  - ${action}`);
  }
}

/** @aiPurpose Present preparation completion, partial recovery and deployment handoff.
 * @aiUsage Call after the apply sequence with remaining manual actions.
 */
export function printPreparationResult({ actions, log }: { actions: string[]; log: SetupLog }): void {
  printManualActions({ actions, log });
  if (actions.length > 0) {
    log(`\nPreparation is partial (exit 2). Complete the listed inputs/account fixes, then run ${SETUP_COMMAND} again and ${SETUP_COMMAND} --check. Completed steps will be reused; no application deployment was started.`);
    return;
  }
  log(`\nConfiguration is prepared. Run ${SETUP_COMMAND} --check, review the project diff and repository checks, then prepare the selected application's release plan as described in docs/getting-started/production.md. A new build/deploy is required for changed NEXT_PUBLIC_* values; setup does not publish application code or establish release readiness.`);
}

/** @aiPurpose Present prerequisites, automatic changes and recheck instructions.
 * @aiUsage Use inspection actions; this function does not apply the plan.
 */
export function printCheckActions({ prerequisites, pending, log }: { prerequisites: string[]; pending: string[]; log: SetupLog }): void {
  if (prerequisites.length + pending.length === 0) {
    log("\nAll inspected prerequisites are configured. Review checks and changes, then prepare the selected application's release plan: docs/getting-started/production.md.");
    return;
  }
  if (prerequisites.length > 0) {
    log("\nInputs or account fixes needed:");
    printMessages({ messages: [...new Set(prerequisites)].map((action) => `- ${action}`), log });
  }
  if (pending.length > 0) {
    log("\nSetup can apply these changes:");
    printMessages({ messages: [...new Set(pending)].map((action) => `- ${action}`), log });
  }
  log(`\nNext steps:\n  1. Complete the inputs above in the selected host's .env or provider console. Saving .env alone does not update GitHub or the deployed Worker.\n  2. Run ${SETUP_COMMAND} with the same target options, verify the plan and enter yes. Saved HTTP_PROXY / HTTPS_PROXY values apply to the next command; an existing proxy wrapper is also supported.\n  3. Run ${SETUP_COMMAND} --check again.\nExit 2 means setup is incomplete, not a crash. pnpm prints ELIFECYCLE for any nonzero exit.\nCredential purposes and where values are stored: docs/setup.md`);
}

/** @aiPurpose Present provider messages on the selected CLI log stream.
 * @aiUsage Pass existing safe diagnostic messages in their original order.
 */
export function printMessages({ messages, log }: { messages: string[]; log: SetupLog }): void {
  for (const message of messages) {
    log(`  ${message}`);
  }
}

/** @aiPurpose Project administrator inspection into the safe report DTO.
 * @aiUsage Use the returned status without exposing password or database state.
 */
export function administratorReport(inspection: AdministratorInspection): NonNullable<SetupReport["administrator"]> {
  return { status: inspection.status, code: inspection.code ?? inspection.status, needsPassword: inspection.status === "create" && inspection.needsPassword, ...(inspection.email ? { email: inspection.email } : {}) };
}

/** @aiPurpose Map native administrator status into its stable report finding.
 * @aiUsage Use for both inspection and post-apply administrator results.
 */
export function administratorFinding(inspection: AdministratorInspection): SetupFinding {
  const status = inspection.status;
  const code = status === "ready" ? "admin.ready" : status === "create" ? "admin.create" : status === "promote" ? "admin.promote" : status === "unknown" ? "admin.unknown" : "admin.blocked";
  return setupFinding({ code, kind: status === "ready" ? "notice" : status === "create" || status === "promote" ? "automatic" : "manual", args: { code: inspection.code ?? status } });
}

/** @aiPurpose Retain native provider findings or derive legacy action summaries.
 * @aiUsage Pass existing provider results; native findings take precedence.
 */
export function providerFindings({ provider, product, pending = [] }: { provider: { findings?: SetupFinding[]; manualActions: string[] }; product: string; pending?: string[] }): SetupFinding[] {
  if (provider.findings) {
    return provider.findings;
  }
  return [
    ...(provider.manualActions.length ? [setupFinding({ code: "setup.manual", kind: "manual", args: { product, count: provider.manualActions.length } })] : []),
    ...(pending.length ? [setupFinding({ code: "setup.pending", kind: "automatic", args: { product, count: pending.length } })] : []),
  ];
}

/** @aiPurpose Replace one provider slice in the mutable setup report.
 * @aiUsage The command owns when to publish the updated report snapshot.
 */
export function replaceProviderFindings({ report, prefixes, findings }: { report: SetupReport; prefixes: string[]; findings: SetupFinding[] }): void {
  report.findings = [...report.findings.filter((finding) => !prefixes.some((prefix) => finding.code.startsWith(prefix))), ...findings];
}

export interface SetupLog {
  (message: string): void;
}

interface SetupPlan {
  log: SetupLog;
  analytics: { workerVariableNames: string[] };
  administrator: { email?: string };
  reset: { env: Record<string, string> };
}
