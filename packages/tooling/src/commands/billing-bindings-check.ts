import { resolve } from "node:path";
import { resolveApplicationContext } from "../application/context.mjs";
import { readApplicationHistory } from "../application/history.mjs";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { assertHistoricalBindings, getProductReadiness } from "@xsaas/saas-server/modules/billing/commerce/bindings.ts";
import type { PaymentBinding } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import { validateBillingCatalog } from "../billing-catalog/check.ts";

const application = resolveApplicationContext();
const BINDINGS_PATH = resolve(application.appRoot, "catalog-bindings/stripe.json");

async function validateBillingBindings({ baselineRef = process.env.BILLING_CATALOG_BASELINE_REF ?? "HEAD" }: { baselineRef?: string } = {}) {
  if (!baselineRef || baselineRef.startsWith("-") || /[\s:]/.test(baselineRef)) {
    throw new Error("billing_invalid_baseline_ref");
  }
  if (application.billingCatalog === undefined) {
    throw new Error(`Application ${application.id} must declare package.json#xsaas.billingCatalog before billing validation.`);
  }
  if (!application.billingCatalog) {
    return { status: "unselected" } as const;
  }
  const [{ registry }, currentText, baselinePath] = await Promise.all([
    validateBillingCatalog({ baselineRef }), readFile(BINDINGS_PATH, "utf8"),
    readApplicationHistory({ context: application, ref: baselineRef, currentPath: BINDINGS_PATH, legacyPath: application.bindingsHistoryPath }),
  ]);
  const current: PaymentBinding[] = JSON.parse(currentText);
  const previous: PaymentBinding[] = baselinePath ? JSON.parse(baselinePath.content) : [];
  assertHistoricalBindings({ previous, next: current });
  for (const binding of current) {
    const readiness = getProductReadiness({ bindings: current, scope: binding, product: registry.getProduct(binding.productRef) });
    if (readiness.status !== "ready") {
      throw new Error(`billing_${readiness.code}`);
    }
  }
  return { status: "validated", bindings: current.length, history: previous.length } as const;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void validateBillingBindings().then((result) => {
    if (result.status === "unselected") {
      console.log(`Application ${application.id} has no billing catalog prerequisite.`);
    } else {
      console.log(`Validated ${result.bindings} bindings; retained ${result.history} historical mappings.`);
    }
  }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "billing_binding_validation_failed");
    process.exitCode = 1;
  });
}
