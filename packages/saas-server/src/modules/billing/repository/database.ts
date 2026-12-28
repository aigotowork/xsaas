/** @aiPurpose Retain the application-selected session for guarded raw and Drizzle batches. */
import type { DrizzleD1Database } from "drizzle-orm/d1";
export type BillingDatabase = DrizzleD1Database & { $client: D1DatabaseSession };
