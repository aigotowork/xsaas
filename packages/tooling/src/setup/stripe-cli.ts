import Stripe from "stripe";

import type { RunCommand, SetupProviderInput } from "./contracts.ts";

const CLI_FLAGS = ["--color", "off", "--log-level", "error"];
const CATALOG_PATH = /^\/v1\/(?:account|products(?:\/prod_[A-Za-z0-9]+)?|prices(?:\/price_[A-Za-z0-9]+)?|billing_portal\/configurations(?:\/bpc_[A-Za-z0-9]+)?|webhook_endpoints(?:\/we_[A-Za-z0-9]+)?)$/;
const PUBLIC_PARAMETER = /^(?:active|limit|starting_after|lookup_keys\[\d+\]|name|product|unit_amount|currency|lookup_key|transfer_lookup_key|recurring\[interval\]|metadata\[template_(?:project|plan_id|addon_id|managed)\]|disabled|url|enabled_events\[\d+\]|features\[(?:customer_update|invoice_history|payment_method_update|subscription_cancel|subscription_update)\]\[(?:enabled|allowed_updates)\](?:\[\d+\])?)$/;
const CREDENTIAL_VALUE = /(?:[srp]k_(?:test|live)_|oak_|whsec_)/;

/** CLI authentication remains inside the CLI; the SDK only serializes and paginates catalog requests. */
export async function createStripeCliClient({ run, env }: {
  run: RunCommand;
  env: SetupProviderInput["env"];
}): Promise<{ stripe: Stripe; accountId: string } | null> {
  const cliEnv = { ...env, STRIPE_API_KEY: undefined, STRIPE_SECRET_KEY: undefined };
  const identity = await run({ command: "stripe", args: ["whoami", "--format", "json", ...CLI_FLAGS], env: cliEnv })
    .catch(() => ({ code: 1, stdout: "", stderr: "" }));
  if (identity.code !== 0) {
    return null;
  }
  let accountId;
  try {
    const account: unknown = JSON.parse(identity.stdout);
    if (!account || typeof account !== "object" || !("authorized" in account) || account.authorized !== true || !("mode" in account) || account.mode !== "test" || !("account_id" in account) || typeof account.account_id !== "string" || !/^acct_[A-Za-z0-9]+$/.test(account.account_id)) {
      return null;
    }
    accountId = account.account_id;
  } catch {
    return null;
  }

  const fetchViaCli: typeof fetch = async (input, init) => {
    const args = catalogCommand({ input, init, accountId });
    const result = await run({ command: "stripe", args, env: cliEnv })
      .catch(() => ({ code: 1, stdout: "", stderr: "" }));
    if (result.code !== 0) {
      throw new Error("Stripe CLI catalog request failed; check test-account permissions. Provider output was withheld.");
    }
    return catalogResponse({ stdout: result.stdout, accountId });
  };
  const stripe = new Stripe("", {
    authenticator: async () => {},
    maxNetworkRetries: 0,
    httpClient: Stripe.createFetchHttpClient(fetchViaCli),
  });
  return { stripe, accountId };
}

function catalogCommand({ input, init, accountId }: {
  input: Parameters<typeof fetch>[0];
  init: Parameters<typeof fetch>[1];
  accountId: string;
}): string[] {
  const { url, method } = catalogRequest({ input, init });
  const args = [method, url.pathname, ...CLI_FLAGS, "--stripe-context", accountId, "--request-header", "Stripe-Livemode: false"];
  if (method === "post") {
    args.push("--confirm");
  }
  const version = new Headers(init?.headers).get("Stripe-Version");
  if (version && /^\d{4}-\d{2}-\d{2}\.[a-z]+$/.test(version)) {
    args.push("--stripe-version", version);
  }
  return [...args, ...catalogParameters({ url, method, body: init?.body })];
}

function catalogRequest({ input, init }: {
  input: Parameters<typeof fetch>[0];
  init: Parameters<typeof fetch>[1];
}): { url: URL; method: "get" | "post" } {
  if (typeof input !== "string") {
    throw new Error("Stripe CLI transport only accepts SDK catalog requests.");
  }
  const url = new URL(input);
  const method = init?.method?.toLowerCase();
  if (url.origin !== "https://api.stripe.com" || !CATALOG_PATH.test(url.pathname) || (method !== "get" && method !== "post")) {
    throw new Error("Stripe CLI transport refused an unsupported catalog operation.");
  }
  return { url, method };
}

function catalogParameters({ url, method, body }: { url: URL; method: string; body: RequestInit["body"] }): string[] {
  if (body !== undefined && typeof body !== "string") {
    throw new Error("Stripe CLI transport requires URL-encoded catalog fields.");
  }
  // Raw get/post has no stdin body option: only these public catalog fields may enter argv.
  const parameters = method === "get" ? url.searchParams : new URLSearchParams(body);
  const args = [];
  for (const [key, value] of parameters) {
    if (!PUBLIC_PARAMETER.test(key) || CREDENTIAL_VALUE.test(value)) {
      throw new Error("Stripe CLI transport refused a private or unsupported catalog field.");
    }
    args.push("-d", `${key}=${value}`);
  }
  return args;
}

function catalogResponse({ stdout, accountId }: { stdout: string; accountId: string }): Response {
  let body: unknown;
  try {
    body = JSON.parse(stdout);
  } catch {
    throw new Error("Stripe CLI returned an invalid catalog response; provider output was withheld.");
  }
  if (!body || typeof body !== "object" || "error" in body || hasLiveResource(body)) {
    throw new Error("Stripe CLI returned a failed or non-test catalog response; provider output was withheld.");
  }
  if (isUnexpectedAccount({ body, accountId })) {
    throw new Error("Stripe CLI account changed during setup; stop and select the intended test account.");
  }
  return Response.json(body);
}

function hasLiveResource(value: unknown): boolean {
  if (!value || typeof value !== "object") {
    return false;
  }
  if ("livemode" in value && value.livemode !== false) {
    return true;
  }
  return "data" in value && Array.isArray(value.data) && value.data.some(hasLiveResource);
}

function isUnexpectedAccount({ body, accountId }: { body: object; accountId: string }): boolean {
  return "object" in body && body.object === "account" && (!("id" in body) || body.id !== accountId);
}
