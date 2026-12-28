/** @aiPurpose Private same-session context for stored-fact read implementations. */
import type { DrizzleD1Database } from "drizzle-orm/d1";
export interface BillingReadContext { db: DrizzleD1Database; now: number }
