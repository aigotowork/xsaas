/** @aiPurpose Project the original native proof expiry without redeeming it or creating a session. */
import "server-only";
import { verifyJWT } from "better-auth/crypto";
import type { AuthEmailProofDependencies } from "./ports";
import type { AuthEmailProofs } from "./contracts";

export function createAuthEmailProofs({ authority, users, now }: AuthEmailProofDependencies): AuthEmailProofs {
  return { legacyContentExpiry };
  async function legacyContentExpiry({ payload }: Parameters<AuthEmailProofs["legacyContentExpiry"]>[0]): Promise<string | null> {
    const context = await authority;
    if (payload.template === "password-reset") {
      const proof = await context.internalAdapter.findVerificationValue(`reset-password:${payload.data.resetToken}`);
      if (!proof || proof.expiresAt.getTime() <= now()) {
        return null;
      }
      const user = await users.findForReset({ userId: proof.value });
      return user?.email === payload.to && !user.bannedAt ? proof.expiresAt.toISOString() : null;
    }
    const proof = await verifyJWT<{ email?: unknown; exp?: unknown }>(payload.data.verificationToken, context.secret);
    if (!proof || proof.email !== payload.to || typeof proof.exp !== "number" || !Number.isFinite(proof.exp) || proof.exp * 1000 <= now()) {
      return null;
    }
    const user = await users.findForVerification({ email: payload.to });
    return user && !user.bannedAt && !user.emailVerified ? new Date(proof.exp * 1000).toISOString() : null;
  }
}
