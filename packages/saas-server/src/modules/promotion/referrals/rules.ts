/** @aiPurpose Candidate precedence, expiry and privacy rules for registration attribution. */
import type { ReferralCandidate } from "./model";

export const REFERRAL_CANDIDATE_TTL_SECONDS = 30 * 24 * 60 * 60;
export const REFERRAL_CODE_MAX_LENGTH = 64;

/** @aiPurpose Normalize the bounded opaque code. @aiUsage Codes are case sensitive. */
export function normalizeReferralCode(code: string): string | null {
  const normalized = code.trim();
  return normalized.length <= REFERRAL_CODE_MAX_LENGTH && /^[A-Za-z0-9_-]+$/.test(normalized) ? normalized : null;
}

/** @aiPurpose Select explicit input before the first unexpired link. @aiUsage An invalid explicit code never falls back to browser attribution. */
export function selectReferralCandidate({ explicitCode, candidate, now }: {
  explicitCode?: string;
  candidate: ReferralCandidate | null;
  now: number;
}): string | null {
  if (explicitCode !== undefined) {
    return normalizeReferralCode(explicitCode);
  }
  if (!candidate || !Number.isSafeInteger(candidate.capturedAt) || candidate.capturedAt > now || now - candidate.capturedAt >= REFERRAL_CANDIDATE_TTL_SECONDS * 1000) {
    return null;
  }
  return normalizeReferralCode(candidate.code);
}

/** @aiPurpose Project an invitee without revealing their email or full name. @aiUsage Pass only a first name, never fall back to email. */
export function maskReferralName(firstName: string | null): string {
  return `${Array.from(firstName?.trim() ?? "")[0] ?? ""}***`;
}
