/** @aiPurpose Compose read-only native proof projections independently of mail delivery and auth hooks. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { createAuthEmailProofs, type AuthEmailProofs } from "@xsaas/saas-server/modules/identity/auth/index.ts";
import { createAuthEmailProofAuthority } from "@xsaas/saas-server/composition/identity/proof-authority.ts";
import { createAuthProofUserRepo } from "@xsaas/saas-server/modules/identity/repository/registration/index.ts";

export function createApplicationAuthEmailProofs(): AuthEmailProofs {
  const db = getDB();
  return createAuthEmailProofs({
    authority: createAuthEmailProofAuthority({ db, secret: getServerConfig().auth.secret }),
    users: createAuthProofUserRepo({ db }),
    now: Date.now,
  });
}
