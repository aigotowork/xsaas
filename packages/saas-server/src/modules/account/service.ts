/** @aiPurpose Assemble personal account capabilities from explicit dependencies. */
import "server-only";
import type { AccountService } from "./contracts";
import type { AccountDependencies } from "./ports";
import { createAccountProfile } from "./profile";
import { createAccountSessions } from "./sessions";
/** @aiPurpose Construct account capabilities without I/O. @aiUsage Keep request resources outside global state. */
export function createAccountService({ access, profiles, sessions, effects, now }: AccountDependencies): AccountService {
  return {
    profile: createAccountProfile({ access, repo: profiles, effects }),
    sessions: createAccountSessions({ access, repo: sessions, now }),
  };
}
