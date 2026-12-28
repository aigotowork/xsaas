
import { clientOAuthMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/saas-vinext/i18n/server.ts";

import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { Alert, AlertDescription, AlertTitle } from "@xsaas/ui/components/feedback/alert.tsx";
import { ADMIN_OAUTH_APPS_PATH, OAUTH_AUTHORIZE_PATH } from "@xsaas/app/config/constants.ts";
import { requestedAdminScopes } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { selectGrantCapEvictions } from "@xsaas/saas-server/modules/oauth/index.ts";
import { createApplicationOAuthService } from "@xsaas/saas-server/composition/identity/oauth.ts";
import { getCurrentSession } from "@xsaas/saas-vinext/utils/auth.ts";
import { redirectToSignIn } from "@xsaas/saas-vinext/utils/auth-redirect.ts";
import { ConsentClient } from "@xsaas/saas-client/features/oauth/consent.client.tsx";

export async function generateMetadata() {
  const t = await getMessages({ module: clientOAuthMessages });
  return {
    title: t.metaTitle(),
    description: t.metaDescription(),
    robots: { index: false, follow: false },
  };
}

/** The authorization request exactly as it arrived, so the client's flow resumes untouched. */
function toAuthQuery(params: Record<string, string | string[] | undefined>): URLSearchParams {
  const authQuery = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    for (const single of [value].flat()) {
      if (single !== undefined) {
        authQuery.append(key, single);
      }
    }
  }

  return authQuery;
}

export default async function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, session] = await Promise.all([searchParams, getCurrentSession()]);

  const authQuery = toAuthQuery(params);

  // Same guard as the dashboard, with the full authorization request preserved so the client's
  // flow resumes untouched after sign-in.
  if (!session) {
    return redirectToSignIn(`${OAUTH_AUTHORIZE_PATH}?${authQuery.toString()}`);
  }

  const isAdmin = session.user.role === ROLES_ENUM.ADMIN;

  let consent;
  try {
    consent = await createApplicationOAuthService().resolveConsentRequest({ authQuery: authQuery.toString(), isAdmin });
  } catch (error) {
    // `warn`: an unknown client or an unregistered redirect URI is the caller's error, not a fault.
    console.warn("OAuth authorize: consent request rejected", error);
    // Answered on this page, never bounced back to the caller: see `InvalidAuthorizationRequest`
    // below for why, and for why the admin hint stays behind the role check.
    const askedForAdminScopes =
      requestedAdminScopes(authQuery.get("scope")?.split(" ") ?? []).length > 0;

    return <InvalidAuthorizationRequest showAdminHint={isAdmin && askedForAdminScopes} />;
  }

  // Named before the user decides, not reported after: approving is what disconnects these, and a
  // user who would rather keep them can still deny. The approval path runs the same selector, so
  // the warning and the eviction cannot disagree.
  const { evicted } = selectGrantCapEvictions({
    apps: await createApplicationOAuthService().listConnectedAppsForUser({ userId: session.userId }),
    clientId: consent.clientId,
  });

  return (
    <main className="container mx-auto flex min-h-screen max-w-lg items-center px-4 py-10">
      <ConsentClient
        evictedAppNames={evicted.map((app) => app.name ?? app.clientId)}
        authQuery={authQuery.toString()}
        clientName={consent.clientName}
        logoUri={consent.logoUri}
        isVerified={consent.isVerified}
        grantedScopes={consent.grantedScopes}
        droppedScopes={consent.droppedScopes}
        adminScopeDescriptions={consent.adminScopeDescriptions}
        adminScopesToVerify={consent.adminScopesToVerify}
        redirectHost={consent.redirectHost}
        cimdHost={consent.cimdHost}
        clientId={consent.clientId}
        isLoopbackRedirect={consent.isLoopbackRedirect}
        userEmail={session.user.email ?? ""}
      />
    </main>
  );
}


/**
 * The refusal for an unknown client or an unregistered redirect URI, which must never be bounced
 * back to the caller — that is exactly the open redirect an authorization server has to refuse.
 *
 * The admin hint is shown only to an admin whose request was asking for internal scopes. This
 * refusal means the client is unknown, which for an agent client usually means its metadata
 * document could not be fetched; naming the next step saves an admin working out why a connection
 * that looks correct is rejected. It stays behind the role check so the internal catalog is never
 * revealed to anyone else.
 */
async function InvalidAuthorizationRequest({ showAdminHint }: { showAdminHint: boolean }) {
  const t = await getMessages({ module: clientOAuthMessages });

  return (
    <main className="container mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-4">
      <Alert variant="destructive">
        <AlertTitle>{t.invalidRequestTitle()}</AlertTitle>
        <AlertDescription>{t.invalidRequestDescription()}</AlertDescription>
      </Alert>

      {showAdminHint ? (
        <Alert>
          <AlertTitle>{t.adminHintTitle()}</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{t.adminHintUnknownClient()}</p>
            <p>
              {t.adminHintVerifyNext.rich( {
                path: ADMIN_OAUTH_APPS_PATH,
                code: (chunks) => <code className="font-mono text-xs">{chunks}</code>,
              })}
            </p>
          </AlertDescription>
        </Alert>
      ) : null}
    </main>
  );
}
