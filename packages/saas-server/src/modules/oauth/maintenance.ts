import "server-only";

import { OAUTH_APP_PRUNE_PAGE_SIZE, OAUTH_CLIENT_REGISTRATION_TTL_SECONDS, OAUTH_CLIENT_RENEWAL_BATCH_SIZE, OAUTH_CLIENT_RENEWAL_INTERVAL_SECONDS, OAUTH_CLIENT_RENEWAL_PAGE_SIZE, OAUTH_PURGE_BATCH_SIZE, OAUTH_UNVERIFIED_CIMD_RETENTION_SECONDS } from "@xsaas/app/config/constants.ts";
import { isCimdClientId } from "./protocol/client-identity";
import type { OAuthMaintenance, OAuthClientRenewalResult } from "./contracts";
import type { OAuthServiceDependencies } from "./ports";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";

export function createMaintenance({ provider, repo, now }: OAuthServiceDependencies): OAuthMaintenance {
  // Early consent backstops labelled some CIMD clients as DCR. A URL-shaped client id is
  // unambiguously CIMD, so both DCR-only sweeps correct those rows before acting on them — otherwise
  // a CIMD identity could be handed a DCR lease it never had, or pruned as an expired one.
  async function correctLegacyCimdAndKeepDcr<T extends { clientId: string }>(
    apps: T[],
  ): Promise<T[]> {
    await repo.correctLegacyCimdOAuthAppSources(
      apps.filter((app) => isCimdClientId(app.clientId)).map((app) => app.clientId),
    );

    return apps.filter((app) => !isCimdClientId(app.clientId));
  }

  type RenewalOutcome = keyof OAuthClientRenewalResult;

  // `updateClient(clientId, {})` re-puts the KV client record and re-applies its registration TTL —
  // the official API doubling as our renewal mechanism, so verified apps never rot and no client
  // record is immortal. Unverified apps are deliberately skipped: they expire on normal DCR garbage
  // collection. Returns how each attempted client came out.
  async function renewVerifiedOAuthClients(): Promise<OAuthClientRenewalResult> {
    const dueBefore = new Date(now().getTime() - OAUTH_CLIENT_RENEWAL_INTERVAL_SECONDS * 1000);
    const due = await repo.listOAuthAppsDueForRenewal({
      limit: OAUTH_CLIENT_RENEWAL_PAGE_SIZE,
      dueBefore,
    });

    const result: OAuthClientRenewalResult = { renewed: 0, missing: 0, failed: 0 };
    if (due.length === 0) {
      return result;
    }

    // Correct rows written by the old consent backstop before touching provider KV: persisting a
    // CIMD id through updateClient() would manufacture a DCR lease for an identity that has none.
    const renewable = await correctLegacyCimdAndKeepDcr(due);
    if (renewable.length === 0) {
      return result;
    }

    const helpers = provider;

    const outcomes = await mapInBatches({
      items: renewable,
      batchSize: OAUTH_CLIENT_RENEWAL_BATCH_SIZE,
      fn: async (app): Promise<RenewalOutcome> => {
        try {
          // Null means the provider record is already gone, and nothing can bring it back: the
          // D1 row has no client secret, so the app must re-register.
          return (await helpers.renewClient(app.clientId)) ? "renewed" : "missing";
        } catch (error) {
          console.error("OAuth client renewal failed", { clientId: app.clientId, error });
          return "failed";
        }
      },
    });

    for (const outcome of outcomes) {
      result[outcome] += 1;
    }

    // Every ATTEMPTED row is stamped, not just the renewed ones: this column is the scan order, so
    // leaving dead clients unstamped would let a page of them occupy every future tick. A transient
    // failure costs one renewal interval, which is many times shorter than the registration TTL.
    await repo.markOAuthAppsRenewalAttempted(renewable.map((app) => app.clientId));

    if (result.missing > 0 || result.failed > 0) {
      console.warn("OAuth clients could not be renewed", {
        missing: result.missing,
        failed: result.failed,
      });
    }

    return result;
  }

  // Provider-side garbage collection runs first, but the mirror prune below does not wait for it: a
  // lookupClient() proves each candidate dead on its own. The sweep restarts its list cursor on every
  // call, so `providerSweepComplete` only reports it and stays false forever above the batch size.
  async function purgeExpiredOAuthData(): Promise<{ mirrorsPruned: number; providerSweepComplete: boolean }> {
    const helpers = provider;
    const providerResult = await helpers.purgeExpiredData({ batchSize: OAUTH_PURGE_BATCH_SIZE });

    const expiredBefore = new Date(
      now().getTime() - OAUTH_CLIENT_REGISTRATION_TTL_SECONDS * 1000,
    );
    const candidates = await repo.listExpiredUnverifiedDcrOAuthApps({
      limit: OAUTH_APP_PRUNE_PAGE_SIZE,
      expiredBefore,
    });

    // A legacy URL-shaped row is deterministically CIMD even if its metadata document is
    // temporarily unavailable. Correct it before lookup so an outage can never make it pruneable.
    const dcrCandidates = await correctLegacyCimdAndKeepDcr(candidates);

    const lookups = await mapInBatches({
      items: dcrCandidates,
      batchSize: OAUTH_CLIENT_RENEWAL_BATCH_SIZE,
      fn: (app) => helpers.lookupClient(app.clientId),
    });
    const missingClientIds = dcrCandidates
      .filter((__app, index) => !lookups[index])
      .map((app) => app.clientId);

    return {
      mirrorsPruned: await repo.deleteUnverifiedDcrOAuthApps(missingClientIds),
      providerSweepComplete: providerResult.done,
    };
  }

  // The provider exposes only per-user grant listing; a bounded global scan cannot prove a client
  // has no grant. Approval-updated timestamps plus the fixed grant TTL provide that proof instead.
  async function pruneExpiredUnverifiedCimdOAuthApps(): Promise<{ mirrorsPruned: number; retentionEnabled: boolean }> {
    if (OAUTH_UNVERIFIED_CIMD_RETENTION_SECONDS === undefined) {
      return { mirrorsPruned: 0, retentionEnabled: false };
    }

    const inactiveBefore = new Date(
      now().getTime() - OAUTH_UNVERIFIED_CIMD_RETENTION_SECONDS * 1000,
    );
    const candidates = await repo.listExpiredUnverifiedCimdOAuthApps({
      limit: OAUTH_APP_PRUNE_PAGE_SIZE,
      inactiveBefore,
    });

    return {
      mirrorsPruned: await repo.deleteExpiredUnverifiedCimdOAuthApps({
        clientIds: candidates.map((app) => app.clientId),
        inactiveBefore,
      }),
      retentionEnabled: true,
    };
  }

  return { renewVerifiedOAuthClients, purgeExpiredOAuthData, pruneExpiredUnverifiedCimdOAuthApps };
}
