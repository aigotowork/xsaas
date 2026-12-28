/** @aiPurpose Share literal provider JSON field expressions between readers and their indexes. */
import { sql, type AnyColumn } from "drizzle-orm";

const FACT_PATHS = {
  invoice: "$.invoiceId", payment_intent: "$.paymentIntentId", charge: "$.chargeId",
} as const;
const BINDING_PATHS = { price: "$.priceId", product: "$.productId" } as const;

/** Literal paths must match expression indexes; callers can only select a declared field. */
export function paymentFactField({ column, kind }: { column: AnyColumn; kind: keyof typeof FACT_PATHS }) {
  return sql<string>`json_extract(${column}, ${sql.raw(`'${FACT_PATHS[kind]}'`)})`;
}

export function paymentBindingField({ column, kind }: { column: AnyColumn; kind: keyof typeof BINDING_PATHS }) {
  return sql<string>`json_extract(${column}, ${sql.raw(`'${BINDING_PATHS[kind]}'`)})`;
}
