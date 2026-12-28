/** @aiPurpose Assemble notification policy, storage and request access within one request or task. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createNotificationRepo } from "@xsaas/saas-server/modules/notifications/repository/index.ts";
import { createIdentityAuthorityRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { createNotificationService, type NotificationService } from "@xsaas/saas-server/modules/notifications/index.ts";
import { createAdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/index.ts";
import { requirePrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { createNotificationAccess } from "./notifications-access";

/** @aiPurpose Bind notification capabilities to one primary-consistent session. @aiUsage Construct after admission; never retain request clients globally. */
export function createApplicationNotificationService(): NotificationService {
  const db = getDB();
  const authority = createIdentityAuthorityRepo({ database: db });
  const identity = createAdminIdentity({ store: authority, currentPrincipal: requirePrincipal });
  return createNotificationService({
    repo: createNotificationRepo({ db }),
    access: createNotificationAccess({ authority, identity }),
    now: () => new Date(),
  });
}
