/** @aiPurpose Bind authoritative D1 session lifecycle and current identity readers per request/task. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createSessionIdentityRepo, createSessionLifecycleRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { createCurrentSessionReader } from "@xsaas/saas-server/modules/identity/auth/session-reader.ts";
import type { CurrentSessionDependencies } from "@xsaas/saas-server/modules/identity/auth/ports.ts";
import { createSessionWorkspaceSelection, type SessionWorkspaceSelection } from "@xsaas/saas-server/modules/identity/sessions/selection.ts";
import { createSessionIdentityReader, type SessionIdentityReader } from "@xsaas/saas-server/modules/identity/sessions/identity.ts";
import { createApplicationPersonalWorkspaceService } from "../teams/workspaces";
import { touchUserLastActiveAt } from "./user-activity";
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";
import type { PersonalWorkspaceOwner } from "@xsaas/saas-server/modules/workspaces/model/index.ts";

/** @aiPurpose Compose current-session policy. @aiUsage The caller supplies its request-cached cookie reader; activity retains the shared isolate throttle. */
export function createApplicationCurrentSessionReader({ readCookieSession }: Pick<CurrentSessionDependencies, "readCookieSession">): () => Promise<SessionValidationResult> {
  return createCurrentSessionReader({ readCookieSession, touchUserLastActiveAt });
}

export function createApplicationSessionIdentityReader(): SessionIdentityReader {
  const db = getDB();
  return createSessionIdentityReader({ repo: createSessionIdentityRepo({ db }), workspaces: createApplicationPersonalWorkspaceService({ db }) });
}
export function createApplicationSessionWorkspaceSelection({ owner }: { owner?: PersonalWorkspaceOwner } = {}): SessionWorkspaceSelection {
  const db = getDB();
  return createSessionWorkspaceSelection({ repo: createSessionLifecycleRepo({ db }),
    identity: createSessionIdentityReader({ repo: createSessionIdentityRepo({ db }), workspaces: createApplicationPersonalWorkspaceService({ db }), owner }),
    now: () => new Date(),
  });
}
