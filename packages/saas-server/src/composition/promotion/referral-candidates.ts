/** @aiPurpose Keep expiring browser candidates separate from durable account attribution. */
import "server-only";
import { parseCookies } from "better-auth/cookies";
import { serialize } from "hono/utils/cookie";
import { applyRequestTransportHeaders } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
import { shouldUseSecureCookies } from "@xsaas/saas-server/runtime/utils/http/cookie-security.ts";
import { putHashedRecord, readHashedRecord, type HashedRecordPayload } from "@xsaas/saas-cloudflare/runtime/kv-record.ts";
import { createBase64UrlToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import type { ReferralCandidate } from "@xsaas/saas-server/modules/promotion/referrals/contracts.ts";
import { REFERRAL_CANDIDATE_TTL_SECONDS } from "@xsaas/saas-server/modules/promotion/referrals/rules.ts";
import type { ReferralCandidateStore } from "@xsaas/saas-server/modules/promotion/referrals/ports.ts";

const CANDIDATE_COOKIE = "promotion_referral";
const CANDIDATE_TOKEN_BYTES = 32;
const CANDIDATE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const CANDIDATE_KV_PREFIX = "promotion:referral-candidate:";

export function createWebReferralCandidateStore({ headers, readToken }: { headers?: Headers; readToken: (name: string) => Promise<string | undefined> }): ReferralCandidateStore {
  return { read: readStoredCandidate, write };

  async function write(candidate: ReferralCandidate): Promise<void> {
    const token = createBase64UrlToken(CANDIDATE_TOKEN_BYTES);
    await putHashedRecord<CandidateRecord>({
      secret: token,
      deriveKey: candidateKey,
      payload: candidate,
      expirationTtlSeconds: REFERRAL_CANDIDATE_TTL_SECONDS,
    });
    const cookie = serialize(CANDIDATE_COOKIE, token, {
      httpOnly: true,
      secure: await shouldUseSecureCookies(),
      sameSite: "lax",
      path: "/",
      maxAge: REFERRAL_CANDIDATE_TTL_SECONDS,
    });
    await applyRequestTransportHeaders(new Headers({ "set-cookie": cookie }));
  }

  async function readStoredCandidate(): Promise<ReferralCandidate | null> {
    const token = headers ? parseCookies(headers.get("cookie") ?? "").get(CANDIDATE_COOKIE) : await readToken(CANDIDATE_COOKIE);
    if (!token || !CANDIDATE_TOKEN_PATTERN.test(token)) {
      return null;
    }
    const result = await readHashedRecord<CandidateRecord>({
      secret: token,
      deriveKey: candidateKey,
      validate: (record) => typeof record.code === "string" && Number.isSafeInteger(record.capturedAt),
    });
    return result.status === "valid" ? { code: result.payload.code, capturedAt: result.payload.capturedAt } : null;
  }

}

function candidateKey(hash: string): string {
  return `${CANDIDATE_KV_PREFIX}${hash}`;
}

interface CandidateRecord extends ReferralCandidate, HashedRecordPayload {}
