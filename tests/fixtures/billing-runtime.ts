/** @aiPurpose Assemble explicit local Billing dependencies; unused provider effects always fail closed. */
import { env } from "cloudflare:workers";
import { createDatabaseClient } from "@xsaas/saas-cloudflare/database/index.ts";
import { createBillingCommerceRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { createBillingAdapters } from "@xsaas/saas-server/modules/billing/access/adapters.ts";
import { getCatalogContentRegistry } from "@xsaas/saas-server/modules/billing/catalog-content/index.ts";
import type { AdminBillingDependencies } from "@xsaas/saas-server/modules/administration/billing/ports.ts";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import type { CheckoutProvider } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { CheckoutRecoveryProvider } from "@xsaas/saas-server/modules/billing/commerce/recovery/contracts.ts";
import { createCheckoutDiscountService } from "@xsaas/saas-server/modules/promotion/discounts/checkout/service.ts";
import { createD1CheckoutAdmissionRepo, type CheckoutAdmissionRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { getRuntimeFeatures } from "@xsaas/app/config/features/runtime.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";

export interface TestRuntimeInput extends Partial<Omit<CommerceRuntime, "repo">> {
  repo?: { [K in keyof CommerceRuntime["repo"]]?: Partial<CommerceRuntime["repo"][K]> };
  database?: D1Database;
  provider?: CheckoutProvider;
  recoveryProvider?: CheckoutRecoveryProvider;
}

const contexts = new WeakMap<object, { getDb(): ReturnType<typeof createDatabaseClient>; database: D1Database }>();

export function createTestBillingContext(runtime: CommerceRuntime) {
  const context = contexts.get(runtime) ?? contexts.get(runtime.repo);
  if (!context) {
    throw new Error("test_billing_context_not_registered");
  }
  return { db: context.getDb(), database: context.database };
}

export function createTestBillingRuntime(input: TestRuntimeInput = {}): CommerceRuntime {
  const inherited = contexts.get(input) ?? (input.repo ? contexts.get(input.repo) : undefined);
  const database = input.database ?? (inherited ? inherited.database : env.D1_DB);
  let db: ReturnType<typeof createDatabaseClient> | undefined;
  function getDb() {
    db ??= createDatabaseClient({ session: database.withSession("first-primary") });
    return db;
  }
  let billingRepo: CommerceRuntime["repo"] | undefined;
  const now = input.now ?? Date.now();
  const provider = input.provider;
  const recovery = input.recoveryProvider;
  let admissionRepo: CheckoutAdmissionRepo | undefined;
  const repo: CommerceRuntime["repo"] = {
    reviews: lazyCapability({ getDefault: () => getBillingRepo().reviews, getOverrides: () => input.repo?.reviews }),
    queries: lazyCapability({ getDefault: () => getBillingRepo().queries, getOverrides: () => input.repo?.queries }),
    providerFacts: lazyCapability({ getDefault: () => getBillingRepo().providerFacts, getOverrides: () => input.repo?.providerFacts }),
    entitlements: lazyCapability({ getDefault: () => getBillingRepo().entitlements, getOverrides: () => input.repo?.entitlements }),
    orderSnapshots: lazyCapability({ getDefault: () => getBillingRepo().orderSnapshots, getOverrides: () => input.repo?.orderSnapshots }),
    checkout: lazyCapability({ getDefault: () => getBillingRepo().checkout, getOverrides: () => input.repo?.checkout }),
    payments: lazyCapability({ getDefault: () => getBillingRepo().payments, getOverrides: () => input.repo?.payments }),
    ledger: lazyCapability({ getDefault: () => getBillingRepo().ledger, getOverrides: () => input.repo?.ledger }),
    fulfillment: lazyCapability({ getDefault: () => getBillingRepo().fulfillment, getOverrides: () => input.repo?.fulfillment }),
    paymentFacts: lazyCapability({ getDefault: () => getBillingRepo().paymentFacts, getOverrides: () => input.repo?.paymentFacts }),
    analyticsSources: lazyCapability({ getDefault: () => getBillingRepo().analyticsSources, getOverrides: () => input.repo?.analyticsSources }),
    sourceAssets: lazyCapability({ getDefault: () => getBillingRepo().sourceAssets, getOverrides: () => input.repo?.sourceAssets }),
  };
  const runtime: CommerceRuntime = {
    repo, registry: input.registry ?? getCatalogRegistry(), bindings: input.bindings ?? [], now,
    resolveLegacyProduct: input.resolveLegacyProduct ?? (() => null),
    checkout: input.checkout ? {
      ...input.checkout,
      ...("provider" in input ? { createProvider: async () => {
        if (!provider) {
          throw new Error("test_checkout_provider_not_injected");
        }
        return provider;
      }, injectedProvider: Boolean(provider) } : {}),
    } : {
      discounts: createCheckoutDiscountService({
        repo: {
          get: (command) => getAdmissionRepo().get(command),
          insert: (command) => getAdmissionRepo().insert(command),
          link: (command) => getAdmissionRepo().link(command),
          usage: (command) => getAdmissionRepo().usage(command),
        },
        loadOffers: async () => [], now: () => now,
      }),
      resolveActor: async ({ actorId }) => ({ actor: { userId: actorId, verified: true, suspended: false, personalWorkspaceId: "" }, registeredAt: 0 }),
      createProvider: async () => {
        if (!provider) {
          throw new Error("test_checkout_provider_not_injected");
        }
        return provider;
      },
      injectedProvider: Boolean(provider),
      ensureCustomer: async () => undefined,
      availability: async () => (await getRuntimeFeatures()).billingCheckout,
      configuredScope: getServerConfig().billing,
      bindAnalytics: async () => undefined, recordAnalytics: async () => undefined,
    },
    recovery: "recoveryProvider" in input ? { createProvider: async () => {
      if (!recovery) {
        throw new Error("test_recovery_provider_not_injected");
      }
      return recovery;
    } } : input.recovery ?? {
      createProvider: async () => { throw new Error("test_recovery_provider_not_injected"); },
    },
  };
  contexts.set(runtime, { getDb, database });
  contexts.set(repo, { getDb, database });
  return runtime;

  function getBillingRepo(): CommerceRuntime["repo"] {
    billingRepo ??= createBillingCommerceRepo({ db: getDb() });
    return billingRepo;
  }

  function getAdmissionRepo(): CheckoutAdmissionRepo {
    // Copies of capabilities must stay inert; admission operations open the fixture's one session lazily.
    admissionRepo ??= createD1CheckoutAdmissionRepo({ db: getDb() });
    return admissionRepo;
  }
}

export function createTestAdminBillingDependencies(input: Partial<AdminBillingDependencies> = {}): AdminBillingDependencies {
  return {
    runtime: createTestBillingRuntime(),
    adapters: createBillingAdapters({ resources: [], capacities: [], meters: [] }),
    content: getCatalogContentRegistry(),
    requireAdmin: async () => { throw new Error("test_admin_access_not_injected"); },
    getWorkspace: async () => { throw new Error("test_workspace_not_injected"); },
    ...input,
  };
}

function lazyCapability<T extends { [K in keyof T]: RepoOperation }>({ getDefault, getOverrides }: {
  getDefault(): T;
  getOverrides(): Partial<T> | undefined;
}): T {
  return new Proxy({} as T, {
    get: (_target, property) => (...args: never[]) => {
      const method = property as keyof T;
      const replacement = getOverrides();
      const operation = replacement?.[method];
      if (operation) {
        return operation.call(replacement, ...args);
      }
      const owner = getDefault();
      return owner[method](...args);
    },
  });
}

interface RepoOperation {
  (...args: never[]): unknown;
}
