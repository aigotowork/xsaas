import type { NativeIdentityRepo } from "@xsaas/saas-server/modules/identity/repository/observability/index.ts";
/** @aiPurpose Enforce live browser administration before native identity reads and revocation. */
import "server-only";
import type { AuthProvider } from "@xsaas/app/config/contracts.ts";
import { ADMIN_IDENTITY_LIMITS } from "@xsaas/saas-server/modules/identity/policy/admin-identity.ts";
import { adminUserSessionsSchema, revokeAdminUserSessionSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-identity.schema.ts";
import type { NativeIdentityAdministration } from "./contracts";
import { selectAdminAuthenticationMethods } from "./methods";

/** @aiPurpose Construct request-scoped native identity administration. @aiUsage Inject the live cookie-admin guard, D1 adapter, safe provider reader and clock; no default authority is captured. */
export function createNativeIdentityAdministration({ repo, requireLiveBrowserAdmin, readProviders, now }: {
  repo: NativeIdentityRepo;
  requireLiveBrowserAdmin: () => Promise<string>;
  readProviders: () => Promise<readonly AuthProvider[]>;
  now: () => Date;
}): NativeIdentityAdministration {
  return {
    async getAuthenticationMethods({ userId, passkeyCount }) {
      await requireLiveBrowserAdmin();
      const [accounts, providers] = await Promise.all([repo.readAccountMethods({ userId }), readProviders()]);
      return selectAdminAuthenticationMethods({ accounts, providers, passkeyCount });
    },
    async listSessions(input) {
      await requireLiveBrowserAdmin();
      const { userId, page } = adminUserSessionsSchema.parse(input);
      const capturedAt = now();
      const limit = ADMIN_IDENTITY_LIMITS.sessionsPerPage;
      const rows = await repo.listSessions({ userId, now: capturedAt, offset: (page - 1) * limit, limit: limit + 1 });
      return { items: rows.slice(0, limit), hasMore: rows.length > limit, page, capturedAt };
    },
    async revokeSession(input) {
      await requireLiveBrowserAdmin();
      const command = revokeAdminUserSessionSchema.parse(input);
      return { revoked: await repo.deleteSession(command) };
    },
    async getDiagnostics({ userId, email }) {
      await requireLiveBrowserAdmin();
      const capturedAt = now();
      const limit = ADMIN_IDENTITY_LIMITS.diagnosticItems;
      const [events, emails] = await Promise.all([
        repo.readAuthenticationEvents({ userId, now: capturedAt, limit: limit + 1 }),
        email ? repo.readAuthenticationEmails({ email, limit: limit + 1 }) : Promise.resolve([]),
      ]);
      return { events: events.slice(0, limit), emails: emails.slice(0, limit),
        eventsTruncated: events.length > limit, emailsTruncated: emails.length > limit, capturedAt };
    },
  };
}
