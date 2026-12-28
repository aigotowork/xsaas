import { resolveApplicationContext } from "../../application/context.mjs";
/** @aiPurpose Own loopback admission, wizard sessions, one-shot plans and job assembly. */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join } from "node:path";

import type { ConfigEnvironment } from "@xsaas/app/config/contracts.ts";
import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { parseSiteUrl } from "@xsaas/saas-server/modules/configuration/policy/site-origin.ts";
import { setupWizardTargetSchema, SETUP_WIZARD_PASSWORD_MAX_LENGTH } from "@xsaas/saas-server/contracts/schemas/setup-wizard.schema.ts";
import { SETUP_COMMAND, getSetupDefaults, readWorkspaceConfig, validateSetupTarget } from "../config.ts";
import { buildWizard, serveFrontend, serveGuide } from "./assets.ts";
import { createSetupRunner, type SetupRunner } from "./cli-runner.ts";
import type { WizardJob, WizardTarget } from "./contracts.ts";
import { readInput, sendJson } from "./http.ts";
import { createEnvironmentSettings, getSetupExecutionEnvironment } from "./settings.ts";
import { createPreparationActions } from "./preparation.ts";

const PROJECT_ROOT = resolveApplicationContext().hostRoot;
const PLAN_LIFETIME_MS = 600_000;

/** @aiPurpose Start the loopback wizard and its existing-CLI adapter.
 * @aiUsage Call stop when done; assetsDirectory permits a prebuilt frontend in host tests.
 */
export async function startSetupWizard({
  port = 0,
  runner = createSetupRunner({ projectRoot: PROJECT_ROOT }),
  assetsDirectory,
  settings = createEnvironmentSettings(),
  preparation = createPreparationActions({ getEnvironment: () => getSetupExecutionEnvironment() }),
  getEnvironment = () => getSetupExecutionEnvironment(),
}: {
  port?: number;
  runner?: SetupRunner;
  assetsDirectory?: string;
  settings?: ReturnType<typeof createEnvironmentSettings>;
  preparation?: ReturnType<typeof createPreparationActions>;
  getEnvironment?: () => ConfigEnvironment;
} = {}) {
  const assets = assetsDirectory ?? (await buildWizard());
  const token = randomBytes(32).toString("hex");
  let job: WizardJob | undefined;
  let plan: WizardJob | undefined;
  let planConfiguration: string | undefined;
  let origin = "";

  const server = createServer((request, response) => {
    void handleRequest({ request, response }).catch(() => {
      if (!response.headersSent) {
        sendJson({ response, status: 500, data: { error: "request-failed" } });
      } else {
        response.end();
      }
    });
  });

  async function handleRequest({
    request,
    response,
  }: {
    request: IncomingMessage;
    response: ServerResponse;
  }) {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    // Ant Design injects component styles; Motion also updates inline animation styles.
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
    if (
      request.headers.host !== new URL(origin).host ||
      (request.headers.origin && request.headers.origin !== origin)
    ) {
      sendJson({
        response,
        status: 403,
        data: { error: "local-origin-required" },
      });
      return;
    }
    const url = new URL(request.url ?? "/", origin);
    if (
      serveFrontend({ request, response, url, assets, token }) ||
      serveGuide({ request, response, url, projectRoot: resolveApplicationContext().repoRoot })
    ) {
      return;
    }
    if (request.headers["x-setup-token"] !== token) {
      sendJson({ response, status: 403, data: { error: "session-required" } });
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/context") {
      const workspace = readWorkspaceConfig();
      const environment = getEnvironment();
      const defaults = getSetupDefaults({
        options: { check: true, yes: false, help: false },
        env: environment,
        workspace,
      });
      sendJson({
        response,
        data: {
          setupCommand: SETUP_COMMAND,
          siteUrl: parseSiteUrl(environment.NEXT_PUBLIC_SITE_URL ?? workspace.wrangler.vars?.NEXT_PUBLIC_SITE_URL),
          target: {
            project: defaults.project,
            domain: defaults.domain,
            repo: defaults.repo,
            email: defaults.email,
            adminEmail: environment.SETUP_ADMIN_EMAIL ?? "",
            stripe: environment.SETUP_STRIPE === "true",
          },
          inputs: getConfigDefinitions()
            .filter((definition) =>
              [
                "AUTH_SECRET",
                "SETUP_ADMIN_PASSWORD",
                "CLOUDFLARE_API_TOKEN",
                "STRIPE_SECRET_KEY",
                "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY",
              ].includes(definition.name),
            )
            .map((definition) => ({
              name: definition.name,
              present: Boolean(environment[definition.name]?.trim()),
            })),
          job,
          planId: plan?.id,
          preparation: preparation.current(),
        },
      });
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/job") {
      sendJson({ response, data: { job } });
      return;
    }
    await handleOperatorRequest({ request, response, url });
  }

  async function handleOperatorRequest({ request, response, url }: {
    request: IncomingMessage;
    response: ServerResponse;
    url: URL;
  }) {
    if (handleOperatorRead({ request, response, url })) {
      return;
    }
    if (
      request.method !== "POST" ||
      !["/api/jobs", "/api/settings", "/api/settings/reveal", "/api/preparation", "/api/preparation/cancel"].includes(url.pathname)
    ) {
      sendJson({ response, status: 404, data: { error: "not-found" } });
      return;
    }
    if (
      request.headers.origin !== origin ||
      !request.headers["content-type"]?.startsWith("application/json")
    ) {
      sendJson({
        response,
        status: 403,
        data: { error: "local-origin-required" },
      });
      return;
    }
    if (url.pathname === "/api/jobs") {
      await handleJob({ request, response });
      return;
    }
    let body: Record<string, unknown>;
    try {
      body = await readInput(request);
    } catch {
      sendJson({ response, status: 400, data: { error: "invalid-input" } });
      return;
    }
    if (url.pathname === "/api/preparation/cancel") {
      cancelPreparation({ response, body });
      return;
    }
    if (isRunningJob(job) || preparation.current()?.state === "running") {
      sendJson({ response, status: 409, data: { error: "job-running" } });
      return;
    }
    if (url.pathname.startsWith("/api/settings")) {
      saveSettings({ response, path: url.pathname, body });
      return;
    }
    startPreparation({ response, body });
  }

  function handleOperatorRead({ request, response, url }: { request: IncomingMessage; response: ServerResponse; url: URL }): boolean {
    if (request.method === "GET" && url.pathname === "/api/preparation") {
      sendJson({ response, data: { job: preparation.current() } });
      return true;
    }
    if (request.method === "GET" && url.pathname === "/api/settings") {
      const result = settings.handle({ method: "GET", path: url.pathname });
      if (result) {
        sendJson({ response, status: result.status, data: result.data });
      }
      return true;
    }
    return false;
  }

  function cancelPreparation({ response, body }: { response: ServerResponse; body: Record<string, unknown> }) {
    try {
      const current = preparation.cancel({ jobId: String(body.jobId ?? "") });
      sendJson({ response, data: { job: current } });
    } catch {
      sendJson({ response, status: 409, data: { error: "request-failed" } });
    }
  }

  function saveSettings({ response, path, body }: { response: ServerResponse; path: string; body: Record<string, unknown> }) {
    const result = settings.handle({ method: "POST", path, body });
    if (result) {
      if (path === "/api/settings" && result.status < 400) {
        plan = undefined;
        planConfiguration = undefined;
      }
      sendJson({ response, status: result.status, data: result.data });
    }
  }

  function startPreparation({ response, body }: { response: ServerResponse; body: Record<string, unknown> }) {
    try {
      if (Object.keys(body).length !== 1 || !Object.hasOwn(body, "action")) {
        throw new Error("Invalid preparation request.");
      }
      const current = preparation.start({ action: body.action });
      plan = undefined;
      planConfiguration = undefined;
      sendJson({ response, status: 202, data: { job: current } });
    } catch {
      sendJson({ response, status: 400, data: { error: "invalid-input" } });
    }
  }

  async function handleJob({
    request,
    response,
  }: {
    request: IncomingMessage;
    response: ServerResponse;
  }) {
    if (isRunningJob(job) || preparation.current()?.state === "running") {
      sendJson({ response, status: 409, data: { error: "job-running" } });
      return;
    }
    let input: ReturnType<typeof parseWizardJobInput>;
    let target: WizardTarget;
    try {
      input = parseWizardJobInput(await readInput(request));
      target = input.target;
    } catch {
      sendJson({ response, status: 400, data: { error: "invalid-input" } });
      return;
    }
    // Recheck after reading the body: another tab may have started a job while this request yielded.
    if (isRunningJob(job) || preparation.current()?.state === "running") {
      sendJson({ response, status: 409, data: { error: "job-running" } });
      return;
    }
    if (
      input.action === "apply" &&
      !hasMatchingPlan({ input, target })
    ) {
      sendJson({ response, status: 409, data: { error: "check-required" } });
      return;
    }
    const current: WizardJob = {
      id: randomUUID(),
      action: input.action,
      target,
      state: "running",
      output: "",
    };
    job = current;
    plan = undefined;
    planConfiguration = undefined;
    const inspectedConfiguration = configurationSignature();
    const args = [
      input.action === "check" ? "--check" : "--yes",
      "--project",
      target.project,
      "--domain",
      target.domain,
      "--repo",
      target.repo,
      "--email",
      target.email,
      "--admin-email",
      target.adminEmail,
      target.stripe ? "--stripe" : "--no-stripe",
    ];
    void runner
      .run({
        args,
        adminPassword:
          input.action === "apply" && typeof input.adminPassword === "string"
            ? input.adminPassword
            : undefined,
        onOutput: (output) => {
          current.output = output;
        },
        onReport: (report) => {
          current.report = report;
        },
      })
      .then((code) => {
        current.code = code;
        current.state =
          code === 0 ? "ready" : code === 2 ? "incomplete" : "failed";
        current.finishedAt = Date.now();
        if (
          current.action === "check" &&
          (code === 0 || code === 2) &&
          inspectedConfiguration === configurationSignature()
        ) {
          plan = current;
          planConfiguration = inspectedConfiguration;
        }
      })
      .catch(() => {
        current.state = "failed";
        current.code = 1;
        current.finishedAt = Date.now();
      });
    sendJson({ response, status: 202, data: { job: current } });
  }

  function hasMatchingPlan({ input, target }: { input: ReturnType<typeof parseWizardJobInput>; target: WizardTarget }): boolean {
    return !(
      !plan ||
      input.planId !== plan.id ||
      planConfiguration !== configurationSignature() ||
      JSON.stringify(plan.target) !== JSON.stringify(target) ||
      !plan.finishedAt ||
      Date.now() - plan.finishedAt > PLAN_LIFETIME_MS
    );
  }

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Unable to bind local setup wizard.");
  }
  origin = `http://127.0.0.1:${address.port}`;
  return {
    server,
    url: origin,
    stop: () => {
      runner.stop();
      preparation.stop();
      server.close(() => {
        if (!assetsDirectory) {
          rmSync(assets, { recursive: true, force: true });
        }
      });
    },
  };
}

function configurationSignature(): string {
  const signature = createHash("sha256");
  const application = resolveApplicationContext();
  for (const file of [join(application.hostRoot, ".env"), application.wranglerConfigPath, join(application.appRoot, "package.json"), join(application.configRoot, "constants.ts")]) {
    try {
      signature.update(readFileSync(file));
    } catch {
      signature.update(`missing:${file}`);
    }
  }
  return signature.digest("hex");
}

function isRunningJob(job: WizardJob | undefined): boolean {
  return job?.state === "running";
}

function parseWizardJobInput(input: Record<string, unknown>): { action: WizardJob["action"]; target: WizardTarget; adminPassword?: string; planId?: unknown } {
  const target = parseWizardTarget(input.target);
  if (input.action !== "check" && input.action !== "apply") {
    throw new Error("Invalid action.");
  }
  if (input.adminPassword !== undefined && (typeof input.adminPassword !== "string" || input.adminPassword.length > SETUP_WIZARD_PASSWORD_MAX_LENGTH)) {
    throw new Error("Invalid password input.");
  }
  return { action: input.action, target, adminPassword: input.adminPassword, planId: input.planId };
}

function parseWizardTarget(value: unknown): WizardTarget {
  const fields = setupWizardTargetSchema.parse(value);
  const target = validateSetupTarget({
    project: String(fields.project),
    domain: String(fields.domain),
    repo: String(fields.repo),
    email: String(fields.email),
  });
  const administrator = validateSetupTarget({
    project: target.projectName,
    domain: target.hostname,
    repo: target.repository,
    email: String(fields.adminEmail),
  });
  return {
    project: target.projectName,
    domain: target.hostname,
    repo: target.repository,
    email: target.email,
    adminEmail: administrator.email,
    stripe: fields.stripe,
  };
}
