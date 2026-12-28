import { describe, expect, test, vi } from "vitest";

import planCatalog from "@xsaas/app/config/constants/plans.json" with { type: "json" };
import addonCatalog from "@xsaas/app/config/constants/addons.json" with { type: "json" };
import { resolveApplicationContext } from "../application/context.mjs";
import { selectProjectResource, setupStripe, stripeSetupEnvKeys, verifyCatalogBindings } from "./stripe-setup.mjs";
import stripeEvents from "@xsaas/saas-server/modules/billing/policy/stripe-webhook-events.json" with { type: "json" };
import { assertHistoricalBindings } from "@xsaas/saas-server/modules/billing/commerce/bindings.ts";

const projectName = resolveApplicationContext().projectName;
const paidPlans = Object.values(planCatalog.plans).filter((plan) => plan.amount > 0);
const billableItems = [...paidPlans, ...Object.values(addonCatalog.addons)];
const webhookUrl = "https://billing.example.com/api/stripe/webhook";

function fakeStripe() {
  const state = { products: [], prices: [], portals: [], webhooks: [] };
  function resourceApi({ name, prefix }) {
    const rows = state[name];
    return {
      list: vi.fn(() => rows.filter((row) => row.active !== false)),
      retrieve: vi.fn(async (id) => {
        const row = rows.find((item) => item.id === id);
        if (!row) {
          throw new Error("Missing test resource");
        }
        return row;
      }),
      create: vi.fn(async (values) => {
        const row = { id: `${prefix}_${rows.length + 1}`, active: true, ...structuredClone(values) };
        rows.push(row);
        return row;
      }),
      update: vi.fn(async (id, values) => {
        const row = rows.find((item) => item.id === id);
        Object.assign(row, structuredClone(values));
        return row;
      }),
    };
  }
  const products = resourceApi({ name: "products", prefix: "prod" });
  const prices = resourceApi({ name: "prices", prefix: "price" });
  prices.list = vi.fn(async ({ lookup_keys }) => ({ data: state.prices.filter((price) => lookup_keys.includes(price.lookup_key)) }));
  const portals = resourceApi({ name: "portals", prefix: "bpc" });
  const webhooks = resourceApi({ name: "webhooks", prefix: "we" });
  const createWebhook = webhooks.create;
  webhooks.create = vi.fn(async (values) => ({ ...await createWebhook(values), secret: "whsec_created" }));
  return {
    state,
    stripe: { accounts: { retrieve: vi.fn(async () => ({ id: "acct_fixture" })) }, products, prices, billingPortal: { configurations: portals }, webhookEndpoints: webhooks },
  };
}

describe("project resource selection", () => {
  test("selects only the exact project and catalog metadata", () => {
    const resources = [
      { id: "legacy", metadata: { template_plan_id: "paid" } },
      { id: "foreign", metadata: { template_project: "another-fork", template_plan_id: "paid" } },
      { id: "other-plan", metadata: { template_project: projectName, template_plan_id: "other" } },
      { id: "own", metadata: { template_project: projectName, template_plan_id: "paid" } },
    ];
    expect(selectProjectResource({ resources, projectName, metadata: { template_plan_id: "paid" } })).toBe(resources[3]);
    expect(selectProjectResource({ resources: resources.slice(0, 3), projectName, metadata: { template_plan_id: "paid" } })).toBeNull();
  });
});

describe("Stripe catalog provisioning", () => {
  test("scopes catalog/portal to the selected application identity and leaves another project's legacy resources intact", async () => {
    const { stripe, state } = fakeStripe();
    state.products.push({ id: "prod_foreign", active: true, name: "Other project", metadata: { template_plan_id: paidPlans[0].id } });
    state.prices.push({ id: "price_foreign", active: true, product: "prod_foreign", lookup_key: `plan_${paidPlans[0].id}_month`, unit_amount: paidPlans[0].amount, currency: paidPlans[0].currency, recurring: { interval: "month" } });
    state.portals.push({ id: "bpc_foreign", active: true, metadata: { template_managed: "true" } });
    const result = await setupStripe({ stripe, env: {}, webhookUrl });

    expect(stripe.products.create).toHaveBeenCalledTimes(billableItems.length);
    expect(stripe.products.update).not.toHaveBeenCalled();
    expect(state.products[0].name).toBe("Other project");
    expect(state.prices[0].active).toBe(true);
    expect(state.prices[0].lookup_key).toBe(`plan_${paidPlans[0].id}_month`);
    expect(stripe.billingPortal.configurations.update).not.toHaveBeenCalled();
    expect(state.products.slice(1).every((product) => product.metadata.template_project === projectName)).toBe(true);
    expect(state.prices.slice(1).every((price) => price.lookup_key.startsWith(`${projectName}:`))).toBe(true);
    expect(Object.fromEntries(result.envEntries).STRIPE_WEBHOOK_SECRET).toBe("whsec_created");
    expect(state.portals[1].metadata.template_project).toBe(projectName);
  });

  test("repeated setup reuses the same project resources and reapplies exact webhook events", async () => {
    const { stripe, state } = fakeStripe();
    const first = await setupStripe({ stripe, env: {}, webhookUrl });
    const second = await setupStripe({ stripe, env: {}, webhookUrl });
    const withoutSecret = first.envEntries.filter(([key]) => key !== "STRIPE_WEBHOOK_SECRET");

    expect(second.envEntries).toEqual(withoutSecret);
    expect(stripe.products.create).toHaveBeenCalledTimes(billableItems.length);
    expect(stripe.prices.create).toHaveBeenCalledTimes(state.prices.length);
    expect(stripe.billingPortal.configurations.create).toHaveBeenCalledTimes(1);
    expect(stripe.webhookEndpoints.create).toHaveBeenCalledTimes(1);
    expect(stripe.webhookEndpoints.update).toHaveBeenCalledTimes(1);
    const events = [...new Set([...stripeEvents.subscription, ...stripeEvents.commerce])];
    expect([...state.webhooks[0].enabled_events].sort()).toEqual(events.sort());
    expect(Object.keys(Object.fromEntries(first.envEntries)).sort()).toEqual(stripeSetupEnvKeys().sort());
  });

  test("scopes first setup to the requested project before application identity is retargeted", async () => {
    const { stripe, state } = fakeStripe();
    const requested = `${projectName}-fork`;
    await setupStripe({ stripe, env: { SETUP_PROJECT: requested } });
    expect(state.products.every((product) => product.metadata.template_project === requested)).toBe(true);
    expect(state.prices.every((price) => price.lookup_key.startsWith(`${requested}:`))).toBe(true);
    expect(state.portals[0].metadata.template_project).toBe(requested);
  });

  test("adopts explicitly configured legacy products, prices and portal without changing IDs", async () => {
    const { stripe, state } = fakeStripe();
    const initial = await setupStripe({ stripe, env: {}, webhookUrl });
    for (const product of state.products) {
      delete product.metadata.template_project;
    }
    for (const price of state.prices) {
      price.lookup_key = price.lookup_key.slice(projectName.length + 1);
    }
    delete state.portals[0].metadata.template_project;
    const env = Object.fromEntries(initial.envEntries);
    const adopted = await setupStripe({ stripe, env, webhookUrl });

    expect(adopted.envEntries).toEqual(initial.envEntries.filter(([key]) => key !== "STRIPE_WEBHOOK_SECRET"));
    expect(stripe.products.create).toHaveBeenCalledTimes(billableItems.length);
    expect(stripe.prices.create).toHaveBeenCalledTimes(state.prices.length);
    expect(stripe.billingPortal.configurations.create).toHaveBeenCalledTimes(1);
    expect(state.products.every((product) => product.metadata.template_project === projectName)).toBe(true);
    expect(state.prices.every((price) => price.lookup_key.startsWith(`${projectName}:`))).toBe(true);
    expect(state.portals[0].metadata.template_project).toBe(projectName);
  });

  test("refuses configured resources already owned by another project", async () => {
    const { stripe, state } = fakeStripe();
    const initial = await setupStripe({ stripe, env: {}, webhookUrl });
    state.products[0].metadata.template_project = "another-project";
    stripe.products.update.mockClear();
    stripe.prices.update.mockClear();
    await expect(setupStripe({ stripe, env: Object.fromEntries(initial.envEntries), webhookUrl })).rejects.toThrow("belongs to another project");
    expect(stripe.products.update).not.toHaveBeenCalled();
    expect(stripe.prices.update).not.toHaveBeenCalled();
  });

  test("does not transfer a lookup key from an unrelated product", async () => {
    const { stripe, state } = fakeStripe();
    await setupStripe({ stripe, env: {} });
    state.prices[0].product = "prod_unrelated";
    stripe.prices.update.mockClear();
    const count = stripe.prices.create.mock.calls.length;
    await expect(setupStripe({ stripe, env: {} })).rejects.toThrow("refers to a different product");
    expect(stripe.prices.update).not.toHaveBeenCalled();
    expect(stripe.prices.create).toHaveBeenCalledTimes(count);
  });

  test("dry runs perform no provider writes", async () => {
    const { stripe } = fakeStripe();
    await setupStripe({ stripe, env: {}, webhookUrl, dryRun: true });
    for (const api of [stripe.products, stripe.prices, stripe.billingPortal.configurations, stripe.webhookEndpoints]) {
      expect(api.create).not.toHaveBeenCalled();
      expect(api.update).not.toHaveBeenCalled();
    }
  });
});

describe("native historical payment bindings", () => {
  const scope = { provider: "stripe", accountId: "acct_fixture", mode: "test" };
  const product = { id: "native-product", revision: 1, price: { amountMinor: 500, currency: "usd" } };
  const candidate = { ...scope, productRef: { id: product.id, revision: 1 }, productId: "prod_native", priceId: "price_native" };
  function bindingProvider() {
    return { prices: { retrieve: vi.fn(async (id) => ({ id, product: "prod_native", unit_amount: 500, currency: "usd", livemode: false, recurring: null })) },
      products: { retrieve: vi.fn(async (id) => ({ id, active: true })) } };
  }
  test("verifies explicit account/mode and retains prior mappings", async () => {
    const stripe = bindingProvider();
    const first = await verifyCatalogBindings({ stripe, ...scope, previous: [], candidates: [candidate], products: [product] });
    expect(first[0]).toEqual({ ...candidate, verifiedPrice: product.price });
    expect(() => assertHistoricalBindings({ previous: first, next: [] })).toThrow("historical_binding_changed");
    expect(await verifyCatalogBindings({ stripe, ...scope, previous: first, candidates: [], products: [product] })).toEqual(first);
    expect(await verifyCatalogBindings({ stripe, ...scope, previous: first, candidates: [candidate], products: [product] })).toEqual(first);
  });
  test("rejects historical reinterpretation and cross-account/mode prices", async () => {
    const stripe = bindingProvider();
    const first = await verifyCatalogBindings({ stripe, ...scope, previous: [], candidates: [candidate], products: [product] });
    await expect(verifyCatalogBindings({ stripe, ...scope, previous: first, candidates: [{ ...candidate, productRef: { id: product.id, revision: 2 } }], products: [{ ...product, revision: 2 }] })).rejects.toThrow("historical_binding_changed");
    await expect(verifyCatalogBindings({ stripe, ...scope, mode: "live", previous: [], candidates: [candidate], products: [product] })).rejects.toThrow("scope_mismatch");
    await expect(verifyCatalogBindings({ stripe, ...scope, previous: [], candidates: [{ ...candidate, accountId: "acct_other" }], products: [product] })).rejects.toThrow("scope_mismatch");
  });
});
