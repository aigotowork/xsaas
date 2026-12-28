import "server-only";
import bindings from "./stripe.json";
import type { PaymentBinding } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import { validateBindings } from "@xsaas/saas-server/modules/billing/commerce/bindings.ts";

// Environment-owned, append-only history. Setup exports verified entries for this file.
export const paymentBindings: readonly PaymentBinding[] = bindings;
validateBindings(paymentBindings);
