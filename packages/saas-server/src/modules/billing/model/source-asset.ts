/** @aiPurpose Describe durable source-grant facts used to project Billing assets across domains. */

/** @aiPurpose Carry the current durable value of one source grant. @aiUsage A missing balance bucket contributes zero reversed units; revocation remains authoritative for non-credit grants. */
export interface BillingSourceAsset {
  sourceId: string;
  amount: number;
  startsAt: number;
  expiresAt: number | null;
  revokedAt: number | null;
  reversed: number;
}
