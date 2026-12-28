/** @aiPurpose Project safe order money from the injected bounded snapshot Repo. */
import type { Purchase } from "../contracts";
import type { CommerceRuntime } from "../runtime";
import type { PurchaseOrderFacts } from "./contracts";
import { createPurchaseOrderFactsReader } from "./reader";
export function readPurchaseOrderFacts({ purchases, runtime }: { purchases: readonly Purchase[]; runtime: CommerceRuntime }): Promise<Map<string, PurchaseOrderFacts>> {
  return createPurchaseOrderFactsReader({ repo: runtime.repo.orderSnapshots }).read({ purchases });
}
