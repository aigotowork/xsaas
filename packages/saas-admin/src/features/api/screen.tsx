import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminOperationsMessages, clientAdminOperationsApiMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Read staff credentials and compose internal endpoint documentation. */
import { getMessages } from "@xsaas/i18n/translator.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { AdminApiEndpointsCard, AdminApiDocumentCard } from "../_components/api/admin-api-endpoints";
import { SITE_NAME } from "@xsaas/app/config/constants.ts";
import { type AdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { formatApiKeyHint } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { formatDate } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";

import { AdminApiKeysPanel } from "../_components/api/admin-api-keys-panel";
import { AdminOAuthGrantsCard } from "../_components/api/admin-oauth-grants-card";

// The admitted API snapshot supplies endpoint and scope data; the browser never imports their server providers.
function toScopeOptions({ descriptions, names }: { descriptions: Record<AdminScope, string>; names: readonly AdminScope[] }): { name: string; description: string }[] {
  return names.map((name) => ({ name, description: descriptions[name] }));
}

/** @aiPurpose Show the current administrator’s keys and OAuth grants. @aiUsage Keep scope catalogs and endpoint construction on the server. */
export async function loadScreen({ locale: contextLocale, signal }: AdminScreenInput) {
  // Independent reads of the two stores an internal credential can live in and request copy.
  const [{ keys, grants, featureState, scopeNames, endpoints }, t, tAdmin] = await Promise.all([
    browserActionClient.getAdminApiAccess(undefined, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminOperationsApiMessages }),
    getMessages({ locale: contextLocale, module: clientAdminOperationsMessages }),
  ]);
  const locale = contextLocale;
  const scopeDescriptions = {
    "admin:read": t.scopeRead(),
    "admin:write": t.scopeWrite(),
  } satisfies Record<AdminScope, string>;

  return (
    <AdminPage
      title={t.siteTitle( { siteName: SITE_NAME })}
      description={t.description.rich( { scope: (chunks) => <code>{chunks}</code> })}
      breadcrumbs={[{ href: "/admin", title: tAdmin.admin() }, { href: endpoints.docs, title: t.metaTitle() }]}
      variant="detail"
    >
      <div className="flex flex-col gap-6">
        <AdminApiEndpointsCard endpoints={endpoints} />
        <AdminApiKeysPanel
          featureState={featureState}
          scopeOptions={toScopeOptions({ descriptions: scopeDescriptions, names: scopeNames })}
          scopeDescriptions={scopeDescriptions}
          endpoints={endpoints}
          keys={keys.map((key) => ({
            id: key.id,
            name: key.name,
            keyHint: formatApiKeyHint({ keyPrefix: key.keyPrefix, last4: key.last4 }),
            scopes: key.scopes,
            createdAt: formatDate(key.createdAt, locale),
            lastUsedAt: key.lastUsedAt ? formatDate(key.lastUsedAt, locale) : null,
            expiresAt: key.expiresAt ? formatDate(key.expiresAt, locale) : null,
          }))}
        />

        <AdminOAuthGrantsCard
          scopeDescriptions={scopeDescriptions}
          grants={grants.map((grant) => ({
            grantId: grant.grantId,
            name: grant.name ?? grant.clientId,
            clientId: grant.clientId,
            isVerified: grant.isVerified,
            scopes: grant.scopes,
            grantedAt: grant.grantedAt ? formatDate(new Date(grant.grantedAt), locale) : null,
          }))}
        />

        <AdminApiDocumentCard url={endpoints.openapi} />
      </div>
    </AdminPage>
  );
}
