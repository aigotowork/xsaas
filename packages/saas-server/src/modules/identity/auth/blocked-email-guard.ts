/** @aiPurpose Refuse new registrations without revealing a matching blocklist entry. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { RegistrationPolicy } from "./contracts";
import type { RegistrationRepo } from "@xsaas/saas-server/modules/identity/repository/registration/index.ts";
/** @aiPurpose Bind registration policy without acquiring runtime resources. @aiUsage Existing accounts use ban policy instead. */
export function createRegistrationPolicy({ repo }: { repo: RegistrationRepo }): RegistrationPolicy {
  return {
    isEmailBlocked: (email) => repo.isEmailBlocked({ email }),
    async assertEmailNotBlocked({ email, messageKey = "Client.Auth.SignUp.errorEmailNotAllowed" }) {
      if (await repo.isEmailBlocked({ email })) {
        throw new ActionError("FORBIDDEN", { key: messageKey });
      }
    },
  };
}
