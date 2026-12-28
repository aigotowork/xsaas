import { fileURLToPath } from "node:url";
import { setupFinding, setupInputError, type SetupFinding } from "./report.ts";
import { parseEnv } from "node:util";

import { resolveApplicationContext } from "../application/context.mjs";
import type { SetupChanges, SetupProviderInput } from "./contracts.ts";
import { createStripeCliClient } from "./stripe-cli.ts";
import { describeSetupVariable } from "./configuration.ts";
import { SETUP_COMMAND } from "./config.ts";

const API_KEYS_URL = "https://dashboard.stripe.com/test/apikeys";
const TEST_SECRET_KEY = /^(?:sk|rk)_test_[A-Za-z0-9]+$/;
const TEST_PUBLISHABLE_KEY = /^pk_test_[A-Za-z0-9]+$/;
export const STRIPE_APPLICATION_KEYS = [
  { name: "STRIPE_SECRET_KEY", pattern: TEST_SECRET_KEY, label: "Secret key (or restricted key)", prefix: "sk_test_ or rk_test_" },
  { name: "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", pattern: TEST_PUBLISHABLE_KEY, label: "Publishable key", prefix: "pk_test_" },
] as const;
const RESOURCE_ASSIGNMENT = /^(STRIPE_PRICE_[A-Z0-9_]+|STRIPE_PORTAL_CONFIG_ID|STRIPE_WEBHOOK_SECRET)=([^\r\n]+)$/gm;
const CATALOG = resolveApplicationContext().billingCatalog === true
  ? await import("../commands/stripe-setup.mjs") : undefined;

export function getSetupPriceKeys(): string[] {
  return CATALOG?.stripeSetupEnvKeys() ?? [];
}

export function inspectStripe({ env }: { env: SetupProviderInput["env"] }): {
  messages: string[];
  manualActions: string[];
  enabled: boolean;
  findings: SetupFinding[];
} {
  if (!CATALOG && env.SETUP_STRIPE === "true") {
    throw setupInputError("Stripe preparation requires the selected application's xsaas.billingCatalog=true and its owned catalog inputs.");
  }
  if (!CATALOG || !hasStripeSettings(env)) {
    return { messages: [env.SETUP_STRIPE === "false" ? "Stripe resource preparation was explicitly skipped; existing billing configuration was retained." : "Stripe billing is optional and is not configured."], manualActions: [], enabled: false, findings: [setupFinding({ code: "stripe.optional" })] };
  }

  const manualActions = appKeyActions(env);
  const enabled = manualActions.length === 0;
  const missing = getSetupPriceKeys().filter((key) => !env[key]?.trim());
  if (missing.length) {
    manualActions.push(`Stripe runtime/catalog configuration is incomplete: ${missing.join(", ")}. Run ${SETUP_COMMAND} --stripe with Stripe CLI test authentication or a matching test application secret key to create/reuse the catalog and endpoint.`);
  }
  return {
    messages: [!enabled ? "Stripe billing is not ready without test application keys; an authenticated test CLI can still prepare its resources." : missing.length ? "Stripe test application keys are present; catalog/webhook configuration still needs setup." : "Stripe test keys and local catalog settings are present; remote billing acceptance remains to be verified."],
    manualActions,
    enabled,
    findings: [
      ...STRIPE_APPLICATION_KEYS.filter(({ name, pattern }) => !pattern.test(env[name]?.trim() ?? "")).map(({ name }) => setupFinding({ code: "stripe.key", kind: "manual", args: { name } })),
      ...(missing.length ? [setupFinding({ code: "stripe.catalog", kind: "automatic", args: { names: missing.join(", ") } })] : []),
    ],
  };
}

export async function applyStripe({ target, env, run }: SetupProviderInput): Promise<SetupChanges> {
  const inspection = inspectStripe({ env });
  const changes: SetupChanges = { wrangler: [], env: {}, messages: inspection.messages, manualActions: inspection.manualActions, findings: [...inspection.findings] };
  const invalidKeys = STRIPE_APPLICATION_KEYS.some(({ name, pattern }) => {
    const value = env[name]?.trim();
    return value && !pattern.test(value);
  });
  if (!CATALOG || !hasStripeSettings(env) || invalidKeys) {
    return changes;
  }
  const generated = await provisionStripe({ target, env, run });
  if (!generated) {
    changes.findings?.push(setupFinding({ code: "stripe.login", kind: "manual" }));
    changes.manualActions.push("Stripe CLI test authentication is unavailable. Run stripe login and select an authorized test account, or supply the durable test application keys in ignored .env, then rerun setup.");
    return changes;
  }
  changes.env = { ...generated };
  for (const { name } of STRIPE_APPLICATION_KEYS) {
    const value = env[name]?.trim();
    if (value) {
      changes.env[name] = value;
    }
  }
  changes.manualActions = appKeyActions({ ...env, ...changes.env });
  changes.findings = inspectStripe({ env: { ...env, ...changes.env } }).findings.filter((finding) => finding.code === "stripe.key");
  changes.findings.push(setupFinding({ code: "stripe.applied", kind: "automatic", status: "complete" }));
  if (!changes.env.STRIPE_WEBHOOK_SECRET && env.STRIPE_WEBHOOK_SECRET?.trim()) {
    changes.env.STRIPE_WEBHOOK_SECRET = env.STRIPE_WEBHOOK_SECRET.trim();
  }
  if (!changes.env.STRIPE_WEBHOOK_SECRET) {
    changes.findings.push(setupFinding({ code: "stripe.webhook", kind: "manual" }));
    changes.manualActions.push(
      `The existing endpoint cannot reveal its signing secret. Save its signing secret from https://dashboard.stripe.com/test/webhooks as STRIPE_WEBHOOK_SECRET in ignored .env (mode 600), then rerun setup.`,
    );
  }
  for (const [key, value] of Object.entries(generated)) {
    if (key !== "STRIPE_WEBHOOK_SECRET") {
      changes.wrangler.push({ path: ["vars", key], value });
    }
  }
  changes.messages = [`Stripe test catalog, portal, and webhook prepared for ${target.hostname}.`,
    ...(!inspection.enabled ? ["Billing is not ready: durable test application keys are still required; CLI authentication was not exported."] : []),
  ];
  return changes;
}

function hasStripeSettings(env: SetupProviderInput["env"]): boolean {
  if (env.SETUP_STRIPE === "true") {
    return true;
  }
  if (env.SETUP_STRIPE === "false") {
    return false;
  }
  return Object.entries(env).some(([key, value]) => (
    (key.startsWith("STRIPE_") || key === "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY") && Boolean(value?.trim())
  ));
}

function appKeyActions(env: SetupProviderInput["env"]): string[] {
  const actions = [];
  for (const { name, pattern, label, prefix } of STRIPE_APPLICATION_KEYS) {
    const value = env[name]?.trim();
    if (!value || !pattern.test(value)) {
      actions.push(
        `${name}: ${value ? "refused; this setup accepts test-mode application keys only" : "required for Stripe billing"}. ${describeSetupVariable(name)}\n` +
        `    Open ${API_KEYS_URL}, select the same test account/environment as the other Stripe key, and copy "${label}" (starts with ${prefix}).\n` +
        `    Paste it after ${name}= in the project's ignored .env (mode 600).\n` +
        `    Then run ${SETUP_COMMAND} to synchronize configuration, followed by ${SETUP_COMMAND} --check. Do not paste private values into terminal arguments or chat.`,
      );
    }
  }
  return actions;
}

async function provisionStripe({ target, env, run }: SetupProviderInput): Promise<Record<string, string> | null> {
  if (!env.STRIPE_SECRET_KEY?.trim()) {
    const client = await createStripeCliClient({ run, env });
    if (!client) {
      return null;
    }
    if (!CATALOG) {
      throw new Error("The selected application has no billing catalog.");
    }
    const { envEntries } = await CATALOG.setupStripe({ stripe: client.stripe, env, projectName: target.projectName, webhookUrl: `https://${target.hostname}/api/stripe/webhook` })
      .catch(() => { throw new Error("Stripe CLI provisioning failed; check test-account permissions and configured resource ownership. Provider output was withheld."); });
    return Object.fromEntries(envEntries);
  }
  const result = await run({
    command: process.execPath,
    args: [fileURLToPath(new URL("../commands/stripe-setup.mjs", import.meta.url)), "--no-write", "--with-webhook", `https://${target.hostname}/api/stripe/webhook`],
    env: { ...env, SETUP_PROJECT: target.projectName, STRIPE_SECRET_KEY: env.STRIPE_SECRET_KEY.trim(), NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() },
  }).catch(() => ({ code: 1, stdout: "", stderr: "" }));
  if (result.code !== 0) {
    throw new Error("Stripe setup failed. Check the test account key permissions for products, prices, customer portal, and webhooks; no child output was disclosed.");
  }
  return parseSetupAssignments(result.stdout);
}

function parseSetupAssignments(stdout: string): Record<string, string> {
  const assignments = [...stdout.matchAll(RESOURCE_ASSIGNMENT)].map((match) => match[0]);
  const generated: Record<string, string> = {};
  for (const [key, value] of Object.entries(parseEnv(assignments.join("\n")))) {
    const prefix = key === "STRIPE_WEBHOOK_SECRET" ? "whsec_" : key === "STRIPE_PORTAL_CONFIG_ID" ? "bpc_" : "price_";
    if (typeof value !== "string" || !new RegExp(`^${prefix}[A-Za-z0-9]+$`).test(value)) {
      throw new Error(`Stripe setup returned an invalid ${key}; no child output was disclosed.`);
    }
    generated[key] = value;
  }
  if (!generated.STRIPE_PORTAL_CONFIG_ID || !Object.keys(generated).some((key) => key.startsWith("STRIPE_PRICE_"))) {
    throw new Error("Stripe setup did not return its catalog and portal configuration; no child output was disclosed.");
  }
  return generated;
}
