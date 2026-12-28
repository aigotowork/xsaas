import "server-only";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { createConnectedApps, GRANT_REVOKE_BATCH_SIZE, selectGrantCapEvictions } from "./connected-apps";
import { createConsent } from "./consent";
import { createMaintenance } from "./maintenance";
import { mirrorDcrRegistration } from "./registration-mirror";
import type { OAuthService } from "./contracts";
import type { OAuthServiceDependencies } from "./ports";

export function createOAuthService(dependencies: OAuthServiceDependencies): OAuthService {
  const { provider, repo, now } = dependencies;
  const grants = createConnectedApps(dependencies);
  const consent = createConsent(dependencies);
  return {
    ...grants,
    ...consent,
    ...createMaintenance(dependencies),
    listOAuthApps: repo.listOAuthApps,
    setOAuthAppVerified: repo.setOAuthAppVerified,
    async deleteOAuthApp({ clientId }) {
      await provider.deleteClient(clientId);
      await repo.deleteOAuthApp(clientId);
    },
    mirrorDcrRegistration: (body) => mirrorDcrRegistration({ body, repo }),
    async approveConsent({ consent: approved, userId }) {
      await consent.persistApprovedOAuthApp(approved);
      const { replaced, evicted } = selectGrantCapEvictions({
        apps: await grants.listConnectedAppsForUser({ userId }),
        clientId: approved.authRequest.clientId,
      });
      const result = await provider.completeAuthorization({
        request: approved.authRequest,
        userId,
        scope: approved.grantedScopes,
        props: { credentialKind: "oauth-grant", userId, clientId: approved.authRequest.clientId },
        metadata: { createdAt: now().getTime(), clientNameAtConsent: approved.clientName },
      });
      // A committed grant must survive cleanup failure. The next consent drains an overshoot.
      await mapInBatches({
        items: [...evicted, ...replaced],
        batchSize: GRANT_REVOKE_BATCH_SIZE,
        fn: (app) => grants.revokeConnectedAppForUser({ grantId: app.grantId, userId })
          .catch((error: unknown) => console.error(`Failed to revoke OAuth grant ${app.grantId}`, error)),
      });
      return result;
    },
  };
}
