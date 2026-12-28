/** @aiPurpose Compose named in-process capabilities for a single request or task. */
import "server-only";
import type { AccountService } from "@xsaas/saas-server/modules/account/index.ts";
import type { TeamService } from "@xsaas/saas-server/modules/teams/index.ts";
import type { BillingService } from "@xsaas/saas-server/modules/billing/index.ts";
import type { NotificationService } from "@xsaas/saas-server/modules/notifications/index.ts";

export interface SaasServices {
  readonly account: AccountService;
  readonly teams: TeamService;
  readonly billing: BillingService;
  readonly notifications: NotificationService;
}

/** Factories receive their resources and product inputs from the owning application's composition. */
export interface SaasServiceProviders {
  account(): AccountService;
  teams(): TeamService;
  billing(): BillingService;
  notifications(): NotificationService;
}

/** @aiPurpose Reuse domain capabilities directly in application business use cases. @aiUsage Construct inside each request/task; providers run on first access, native operations retain live authorization, and consumers receive only their required capability. */
export function createSaasServices(providers: SaasServiceProviders): SaasServices {
  const account = scopedCapability(providers.account);
  const teams = scopedCapability(providers.teams);
  const billing = scopedCapability(providers.billing);
  const notifications = scopedCapability(providers.notifications);
  return {
    get account() {
      return account();
    },
    get teams() {
      return teams();
    },
    get billing() {
      return billing();
    },
    get notifications() {
      return notifications();
    },
  };
}

function scopedCapability<T>(create: () => T): () => T {
  let capability: T | undefined;
  return () => capability ??= create();
}
