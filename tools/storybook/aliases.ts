/** @aiPurpose Declare exact preview substitutions before Vite traverses server and external-effect imports. */
import { fileURLToPath } from "node:url";
import { basename, dirname, isAbsolute, resolve } from "node:path";
import type { Alias } from "vite";

const tagPreview = fileURLToPath(new URL("./mocks/google-tag.ts", import.meta.url));
const tagSpecifier = "@xsaas/app/host/src/app/[locale]/_components/runtime/analytics/browser/google-tag.ts";
const nativeTagSpecifier = "@xsaas/saas-vinext/browser/google-tag.ts";
const fulfillmentPreview = "@xsaas/saas-admin/features/billing/_components/commerce/scenarios/fulfillment-investigation.preview.ts";
const teamBillingPreview = "@xsaas/saas-admin/features/_components/teams/team-billing-card.preview.ts";
const adminRuntime = "@xsaas/saas-admin/features/_components/scenarios/admin-runtime.preview.ts";
const browserClientSpecifier = "@xsaas/app/generated/browser/client.ts";
const browserReadPreviews = [
  ...[
    "_components/users/user-credentials-section.tsx",
    "_components/users/identity/user-authentication-methods.tsx",
    "_components/users/identity/user-identity-section.tsx",
    "_components/users/access/user-ban-section.tsx",
    "_components/teams/team-sections.tsx",
  ].map((owner) => ["@xsaas/saas-admin/features/" + owner, adminRuntime] as const),
  ["@xsaas/saas-admin/features/_components/teams/team-billing-card.tsx", teamBillingPreview],
  ["@xsaas/saas-admin/features/billing/_components/commerce/fulfillment-investigation.tsx", fulfillmentPreview],
  ["@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx", fulfillmentPreview],
] as const;

const aliasRules: StorybookAliasRule[] = [
  { find: /^@xsaas\/app\/generated\/(?:actions|browser)\/(?:api-keys|teams|workspaces|notifications|identity|analytics-context)\.ts$/, replacement: fileURLToPath(new URL("./mocks/actions.ts", import.meta.url)) },
  { find: /^@xsaas\/app\/generated\/(?:actions|browser)\/cms\.ts$/, specifier: "@xsaas/saas-admin/features/cms/_components/scenarios/cms-actions.mock.ts" },
  { find: /^@xsaas\/app\/generated\/(?:actions|browser)\/content\.ts$/, specifier: "@xsaas/saas-admin/features/seo/_components/seo-actions.mock.ts" },
  { find: /^@xsaas\/app\/generated\/(?:actions|browser)\/preferences\.ts$/, replacement: fileURLToPath(new URL("./mocks/preferences.ts", import.meta.url)) },
  { find: /^@xsaas\/app\/generated\/(?:actions|browser)\/admin-billing\.ts$/, specifier: "@xsaas/saas-admin/features/billing/_components/scenarios/admin-billing.actions.preview.ts" },
  { find: /^@xsaas\/app\/generated\/(?:actions|browser)\/admin-promotions\.ts$/, specifier: "@xsaas/saas-admin/features/promotions/_components/scenarios/admin-promotions.actions.preview.ts" },
  { find: /^@xsaas\/app\/generated\/(?:actions|browser)\/admin-teams\.ts$/, specifier: "@xsaas/saas-admin/features/_components/teams/team-billing.actions.preview.ts" },
  { find: /^@xsaas\/app\/generated\/(?:actions|browser)\/billing\.ts$/, specifier: "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/billing-actions.preview.ts" },
  { find: /^@xsaas\/app\/generated\/(?:actions|browser)\/(?:administration|admin-identity|admin-blocked-emails|notification-admin|mail-compose|mail-admin)\.ts$/, specifier: "@xsaas/saas-admin/features/_components/scenarios/admin-actions.preview.ts" },
  { find: /^@xsaas\/saas-server\/composition\/identity\/(?:index|native-identity)\.ts$/, specifier: adminRuntime },
  { find: /^@xsaas\/saas-server\/composition\/analytics\/commerce\.ts$/, replacement: fileURLToPath(new URL("./mocks/commerce-analytics.ts", import.meta.url)) },
  { find: /^@xsaas\/saas-vinext\/browser\/google-tag\.ts$/, replacement: tagPreview },
  { find: /^@xsaas\/(?:saas-client\/runtime\/auth-client|saas-server\/modules\/identity\/auth\/client)\.ts$/, replacement: fileURLToPath(new URL("./mocks/auth-client.ts", import.meta.url)) },
  { find: /^@xsaas\/saas-vinext\/i18n\/server\.ts$/, replacement: fileURLToPath(new URL("./mocks/i18n-server.ts", import.meta.url)) },
  { find: /^@marsidev\/react-turnstile$/, replacement: fileURLToPath(new URL("./mocks/turnstile.tsx", import.meta.url)) },
  { find: /^@prisma\/studio-core\/data\/bff$/, replacement: fileURLToPath(new URL("./mocks/studio-bff.ts", import.meta.url)) },
  { find: /^@xsaas\/saas-server\/runtime\/utils\/stats\.ts$/, replacement: fileURLToPath(new URL("./mocks/stats.ts", import.meta.url)) },
];

/** @aiPurpose Define one preview relation without selecting an application at import time. @aiUsage The host supplies its explicit context; lint supplies each native compiler resolver. */
export function createStorybookAliases({ resolveSource }: { resolveSource: (input: SourceRequest) => string | undefined }) {
  function replacement({ rule, importer }: { rule: StorybookAliasRule; importer?: string }) {
    return rule.specifier ? resolveSource({ specifier: rule.specifier, importer }) : rule.replacement;
  }
  function aliases(): Alias[] {
    return aliasRules.flatMap((rule) => {
      const target = replacement({ rule });
      return target ? [{ find: rule.find, replacement: target }] : [];
    });
  }
  function resolveStorybookAlias({ source, importer }: EffectRequest) {
    const rule = aliasRules.find(({ find }) => find.test(source));
    if (!rule) {
      return null;
    }
    if (source.startsWith("@xsaas/app/") && !resolveSource({ specifier: source, importer })) {
      return null;
    }
    return replacement({ rule, importer }) ?? null;
  }
  function resolveStorybookEffect({ source, importer }: EffectRequest) {
    if (!importer) {
      return null;
    }
    const owner = importer.split("?")[0];
    if (source === browserClientSpecifier || isAbsolute(source)) {
      const client = resolveSource({ specifier: browserClientSpecifier, importer: owner });
      if (client && (source === browserClientSpecifier || source === client)) {
        const match = browserReadPreviews.find(([specifier]) => resolveSource({ specifier, importer: owner }) === owner);
        return match ? resolveSource({ specifier: match[1], importer: owner }) ?? null : null;
      }
      if (source === resolveSource({ specifier: nativeTagSpecifier, importer: owner })) {
        return tagPreview;
      }
    }
    if (!source.startsWith(".")) {
      return null;
    }
    const target = resolve(dirname(owner), source);
    return [tagSpecifier, nativeTagSpecifier].some((specifier) => {
      const name = basename(specifier);
      if (![name, name.replace(/\.ts$/, "")].includes(basename(target))) {
        return false;
      }
      const file = resolveSource({ specifier, importer: owner });
      return file && (target === file || target === file.replace(/\.ts$/, ""));
    }) ? tagPreview : null;
  }
  return { aliases, resolveStorybookAlias, resolveStorybookEffect };
}

interface StorybookAliasRule {
  find: RegExp;
  replacement?: string;
  specifier?: string;
}

interface SourceRequest {
  specifier: string;
  importer?: string;
}

interface EffectRequest {
  source: string;
  importer?: string;
}
