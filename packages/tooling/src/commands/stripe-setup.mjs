// Idempotent team billing setup, driven by the application's plan/add-on catalogs.
// pnpm stripe:setup [--live] [--with-webhook <publicUrl>] [--no-write] [--dry-run]
// --no-write emits assignments for the setup provider to capture privately; it never writes .env.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import planCatalog from "@xsaas/app/config/constants/plans.json" with { type: "json" };
import addonCatalog from "@xsaas/app/config/constants/addons.json" with { type: "json" };
import stripeEvents from "@xsaas/saas-server/modules/billing/policy/stripe-webhook-events.json" with { type: "json" };
import { upsertEnvVars } from "../utils/env-file.mjs";
import { resolveApplicationContext } from "../application/context.mjs";

const application = resolveApplicationContext();
const REPO_ROOT = application.appRoot;
const CATALOGS = [["plan", planCatalog.plans], ["addon", addonCatalog.addons]];
const WEBHOOK_EVENTS = [...new Set([...stripeEvents.subscription, ...stripeEvents.commerce])];
// Plan changes and cancellation stay in-app so there is one subscription mutation path.
const PORTAL_FEATURES = {
  customer_update: { enabled: true, allowed_updates: ["name", "email", "address", "phone", "tax_id"] },
  invoice_history: { enabled: true },
  payment_method_update: { enabled: true },
  subscription_cancel: { enabled: false },
  subscription_update: { enabled: false },
};

/**
 * The same provisioner serves the CLI and isolated tests; project names come from package.json.
 * @param {{stripe: import("stripe").default, env?: Record<string, string | undefined>, projectName?: string, dryRun?: boolean, webhookUrl?: string | null}} options
 */
export async function setupStripe({ stripe, env = process.env, projectName = resolveProjectName(env), dryRun = false, webhookUrl = null }) {
  if (typeof projectName !== "string" || !projectName.trim()) {
    throw new Error("Set a nonempty package.json name before provisioning Stripe.");
  }
  const account = await stripe.accounts.retrieve();
  const products = [];
  for await (const product of stripe.products.list({ active: true, limit: 100 })) {
    products.push(product);
  }

  const envEntries = [];
  const options = { projectName, dryRun };
  for (const [kind, catalog] of CATALOGS) {
    for (const item of Object.values(catalog)) {
      if (kind === "plan" && item.amount === 0) {
        continue;
      }
      envEntries.push(...await ensureCatalogEntry({ stripe, products, kind, item, env, ...options }));
    }
  }

  const portal = await ensurePortalConfiguration({ stripe, env, ...options });
  envEntries.push(["STRIPE_PORTAL_CONFIG_ID", portal.id]);
  if (webhookUrl) {
    const webhook = await ensureWebhook({ stripe, url: webhookUrl, ...options });
    if (webhook?.secret) {
      envEntries.push(["STRIPE_WEBHOOK_SECRET", webhook.secret]);
    }
  }
  return { accountId: account.id, envEntries };
}

/** The inspection uses the same variants and env names as actual provisioning. */
export function stripeSetupEnvKeys() {
  const keys = ["STRIPE_PORTAL_CONFIG_ID", "STRIPE_WEBHOOK_SECRET"];
  for (const [kind, catalog] of CATALOGS) {
    for (const item of Object.values(catalog)) {
      if (kind === "plan" && item.amount === 0) {
        continue;
      }
      for (const variant of priceVariants({ kind, item })) {
        keys.push(priceEnvKey({ kind, item, variant }));
      }
    }
  }
  return keys;
}

/** Legacy unscoped resources require an explicit configured reference before they can be adopted. */
export function selectProjectResource({ resources, projectName, metadata }) {
  return resources.find((resource) => (
    resource.metadata?.template_project === projectName &&
    Object.entries(metadata).every(([key, value]) => resource.metadata?.[key] === value)
  )) ?? null;
}

function priceVariants({ kind, item }) {
  const interval = kind === "plan" ? item.interval : "month";
  const variants = [{ interval, amount: item.amount }];
  const discount = planCatalog.yearlyDiscountPercent;
  if (discount !== undefined && interval === "month") {
    variants.push({ interval: "year", amount: Math.round(item.amount * 12 * (100 - discount) / 100) });
  }
  return variants;
}

function resolveProjectName(env) {
  return env.SETUP_PROJECT?.trim() || application.projectName;
}

function priceEnvKey({ kind, item, variant }) {
  const base = `STRIPE_PRICE_${kind === "addon" ? "ADDON_" : ""}${item.id.toUpperCase().replaceAll("-", "_")}`;
  const baseInterval = kind === "plan" ? item.interval : "month";
  return variant.interval === baseInterval ? base : `${base}_${variant.interval.toUpperCase()}`;
}

async function ensureCatalogEntry({ stripe, products, kind, item, env, projectName, dryRun }) {
  const variants = priceVariants({ kind, item });
  const configured = new Map();
  for (const variant of variants) {
    const envKey = priceEnvKey({ kind, item, variant });
    const priceId = env[envKey]?.trim();
    if (priceId) {
      configured.set(envKey, await stripe.prices.retrieve(priceId));
    }
  }
  const product = await ensureProduct({ stripe, products, kind, item, configured: [...configured.values()], projectName, dryRun });
  const entries = [];
  for (const variant of variants) {
    const envKey = priceEnvKey({ kind, item, variant });
    const price = await ensurePrice({ stripe, product, item, kind, variant, configured: configured.get(envKey), projectName, dryRun });
    entries.push([envKey, price.id]);
  }
  return entries;
}

function assertProjectOwnership({ resource, projectName }) {
  const owner = resource.metadata?.template_project;
  if (owner && owner !== projectName) {
    throw new Error(`Configured Stripe resource ${resource.id} belongs to another project; correct the configured IDs.`);
  }
}

async function ensureProduct({ stripe, products, kind, item, configured, projectName, dryRun }) {
  const field = `template_${kind}_id`;
  const configuredProducts = new Set(configured.map((price) => typeof price.product === "string" ? price.product : price.product.id));
  if (configuredProducts.size > 1) {
    throw new Error(`Configured ${item.id} prices refer to different products; correct their environment variables.`);
  }
  let existing;
  if (configuredProducts.size) {
    const productId = [...configuredProducts][0];
    existing = products.find((product) => product.id === productId);
    if (!existing) {
      throw new Error(`Configured ${item.id} prices need an active product in this account.`);
    }
    assertCatalogProduct({ product: existing, projectName, kind, item });
  } else {
    existing = selectProjectResource({ resources: products, projectName, metadata: { [field]: item.id } });
  }
  const metadata = { template_project: projectName, [field]: item.id };
  if (existing) {
    if (!dryRun) {
      const updated = await stripe.products.update(existing.id, { name: item.name, metadata });
      Object.assign(existing, updated);
    }
    return existing;
  }
  if (dryRun) {
    return { id: `(dry-run:${kind}-${item.id})` };
  }
  const created = await stripe.products.create({ name: item.name, metadata });
  products.push(created);
  return created;
}

function assertCatalogProduct({ product, projectName, kind, item }) {
  assertProjectOwnership({ resource: product, projectName });
  const ownId = product.metadata?.[`template_${kind}_id`];
  const otherId = product.metadata?.[kind === "plan" ? "template_addon_id" : "template_plan_id"];
  if ((ownId && ownId !== item.id) || otherId) {
    throw new Error(`Configured ${item.id} prices belong to a different catalog entry.`);
  }
}

async function ensurePrice({ stripe, product, item, kind, variant, configured, projectName, dryRun }) {
  const lookupKey = `${projectName}:${kind}_${item.id}_${variant.interval}`;
  if (lookupKey.length > 200) {
    throw new Error("The package.json name and catalog ID exceed Stripe's 200-character lookup-key limit.");
  }
  const named = await findPriceByLookupKey({ stripe, lookupKey, productId: product.id });
  const existing = configured ?? named;
  if (matchesPrice({ price: existing, item, variant })) {
    if (!dryRun && existing.lookup_key !== lookupKey) {
      return stripe.prices.update(existing.id, { lookup_key: lookupKey, transfer_lookup_key: Boolean(named) });
    }
    return existing;
  }
  if (dryRun) {
    return { id: `(dry-run:${lookupKey})` };
  }
  // Prices are immutable; commit the replacement before archiving the explicitly owned old price.
  const created = await stripe.prices.create({
    product: product.id, unit_amount: variant.amount, currency: item.currency,
    recurring: { interval: variant.interval }, lookup_key: lookupKey, transfer_lookup_key: Boolean(named),
  });
  if (existing) {
    await stripe.prices.update(existing.id, { active: false });
  }
  return created;
}

async function findPriceByLookupKey({ stripe, lookupKey, productId }) {
  const found = await stripe.prices.list({ lookup_keys: [lookupKey], limit: 1 });
  const named = found.data[0];
  if (named && named.product !== productId) {
    throw new Error(`Stripe lookup key ${lookupKey} refers to a different product; correct the catalog before setup.`);
  }
  return named;
}

function matchesPrice({ price, item, variant }) {
  return price?.active && price.unit_amount === variant.amount && price.currency === item.currency && price.recurring?.interval === variant.interval;
}

async function ensurePortalConfiguration({ stripe, env, projectName, dryRun }) {
  let existing;
  const configuredId = env.STRIPE_PORTAL_CONFIG_ID?.trim();
  if (configuredId) {
    existing = await stripe.billingPortal.configurations.retrieve(configuredId);
    assertProjectOwnership({ resource: existing, projectName });
    if (!existing.active) {
      throw new Error("The configured Stripe portal configuration must be active.");
    }
  } else {
    const configurations = [];
    for await (const configuration of stripe.billingPortal.configurations.list({ active: true, limit: 100 })) {
      configurations.push(configuration);
    }
    existing = selectProjectResource({ resources: configurations, projectName, metadata: { template_managed: "true" } });
  }
  const values = { features: PORTAL_FEATURES, metadata: { template_managed: "true", template_project: projectName } };
  if (existing) {
    return dryRun ? existing : stripe.billingPortal.configurations.update(existing.id, values);
  }
  return dryRun ? { id: "(dry-run:portal-config)" } : stripe.billingPortal.configurations.create(values);
}

async function ensureWebhook({ stripe, url, projectName, dryRun }) {
  for await (const endpoint of stripe.webhookEndpoints.list({ limit: 100 })) {
    if (endpoint.url === url) {
      assertProjectOwnership({ resource: endpoint, projectName });
      return dryRun ? endpoint : stripe.webhookEndpoints.update(endpoint.id, {
        enabled_events: WEBHOOK_EVENTS, disabled: false, metadata: { template_project: projectName },
      });
    }
  }
  return dryRun ? null : stripe.webhookEndpoints.create({ url, enabled_events: WEBHOOK_EVENTS, metadata: { template_project: projectName } });
}

function parseArgs(argv) {
  const args = { live: false, dryRun: false, noWrite: false, webhookUrl: null, bindingsInput: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--live") {
      args.live = true;
    } else if (argv[i] === "--dry-run") {
      args.dryRun = true;
    } else if (argv[i] === "--no-write" || argv[i] === "--print-only") {
      args.noWrite = true;
    } else if (argv[i] === "--with-webhook") {
      args.webhookUrl = argv[++i];
      if (!args.webhookUrl || new URL(args.webhookUrl).protocol !== "https:") {
        throw new Error("--with-webhook requires an HTTPS endpoint URL.");
      }
    } else if (argv[i] === "--bindings-input") {
      args.bindingsInput = argv[++i];
      if (!args.bindingsInput) {
        throw new Error("--bindings-input requires a JSON array file.");
      }
    }
    // --write-env remains accepted: writing price/config IDs is already the default.
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error("Missing STRIPE_SECRET_KEY. Set it in ignored .env or the environment.");
  }
  const isTestKey = /^(?:sk|rk)_test_[A-Za-z0-9]+$/.test(secretKey);
  const isLiveKey = /^(?:sk|rk)_live_[A-Za-z0-9]+$/.test(secretKey);
  if (!isTestKey && !(args.live && isLiveKey)) {
    throw new Error("Refusing a non-test application key. Live application keys require --live.");
  }
  const { default: Stripe } = await import("stripe");
  const stripe = new Stripe(secretKey, { httpClient: Stripe.createFetchHttpClient() });
  if (args.bindingsInput) {
    const [{ loadCatalogSources }, { validateCatalogManifest }] = await Promise.all([
      import("../billing-catalog/check.ts"), import("@xsaas/saas-server/modules/billing/catalog/registry.ts"),
    ]);
    const registry = validateCatalogManifest({ current: await loadCatalogSources() });
    const file = join(REPO_ROOT, "catalog-bindings/stripe.json");
    const bindings = await verifyCatalogBindings({ stripe, accountId: (await stripe.accounts.retrieve()).id,
      mode: isTestKey ? "test" : "live", previous: JSON.parse(readFileSync(file, "utf8")),
      candidates: JSON.parse(readFileSync(args.bindingsInput, "utf8")), products: registry.document.products });
    const output = `${JSON.stringify(bindings, null, 2)}\n`;
    if (args.dryRun || args.noWrite) {
      console.log(output);
    } else {
      writeFileSync(file, output);
      console.log(`Verified ${bindings.length} immutable payment bindings; wrote ${file}.`);
    }
    return;
  }
  const projectName = resolveProjectName(process.env);
  const { accountId, envEntries } = await setupStripe({ stripe, ...args, projectName });
  console.log(`Target Stripe account: ${accountId} (${isTestKey ? "test mode" : "LIVE"}), project: ${projectName}`);
  console.log("\n--- .env values ---");
  for (const [key, value] of envEntries) {
    console.log(`${key}=${value}`);
  }
  if (!args.dryRun && !args.noWrite) {
    // Only resource IDs go to .env here; the setup provider privately handles the signing secret.
    const publicEntries = envEntries.filter(([key]) => key !== "STRIPE_WEBHOOK_SECRET");
    const { updated, appended } = upsertEnvVars({ filePath: join(application.hostRoot, ".env"), entries: publicEntries });
    console.log(`\nWrote ${publicEntries.length} resource IDs (${updated.length} replaced, ${appended.length} appended).`);
  }
}

/** Reads configured Price/Product objects; only the local binding export is written by the CLI. */
export async function verifyCatalogBindings({ stripe, accountId, mode, previous, candidates, products }) {
  const { assertHistoricalBindings, validateBindings } = await import("@xsaas/saas-server/modules/billing/commerce/bindings.ts");
  const next = [...previous];
  for (const candidate of candidates) {
    if (candidate.provider !== "stripe" || candidate.accountId !== accountId || candidate.mode !== mode) {
      throw new Error("billing_binding_scope_mismatch");
    }
    const product = products.find((entry) => entry.id === candidate.productRef.id && entry.revision === candidate.productRef.revision);
    if (!product) {
      throw new Error("billing_binding_product_missing");
    }
    const { price, providerProduct } = await verifyProviderPrice({ stripe, candidate, product, mode });
    const verified = { provider: "stripe", accountId, mode, productRef: candidate.productRef,
      productId: providerProduct.id, priceId: price.id, verifiedPrice: product.price };
    const index = next.findIndex((entry) => entry.accountId === accountId && entry.mode === mode && entry.priceId === price.id);
    if (index === -1) {
      next.push(verified);
    } else {
      next[index] = verified;
    }
  }
  validateBindings(next);
  assertHistoricalBindings({ previous, next });
  return next;
}

async function verifyProviderPrice({ stripe, candidate, product, mode }) {
  const price = await stripe.prices.retrieve(candidate.priceId);
  const providerProductId = typeof price.product === "string" ? price.product : price.product.id;
  const providerProduct = await stripe.products.retrieve(providerProductId);
  if (price.livemode !== (mode === "live") || providerProduct.deleted || providerProduct.id !== candidate.productId
    || price.unit_amount !== product.price.amountMinor || price.currency !== product.price.currency
    || (price.recurring?.interval ?? undefined) !== product.price.interval || (price.recurring && price.recurring.interval_count !== 1)) {
    throw new Error("billing_binding_price_mismatch");
  }
  return { price, providerProduct };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch(() => {
    console.error("Stripe setup failed. Check the application key, its permissions, and configured resource ownership; provider errors are withheld to protect credentials.");
    process.exitCode = 1;
  });
}
