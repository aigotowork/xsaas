"use client";
import { clientCommonMessages, clientSettingsNavMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@xsaas/ui/components/navigation/breadcrumb.tsx";
import { usePathname } from "@xsaas/saas-client/runtime/navigation.tsx";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { capitalize } from "@xsaas/saas-server/runtime/utils/text.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

// Known route segments that have a dedicated Settings.Nav translation label.
const SEGMENT_TITLE_KEYS: Record<string, "security" | "sessions" | "apiMcp"> = {
  security: "security",
  sessions: "sessions",
  "api-mcp": "apiMcp",
};

/** @aiPurpose Describe the current settings destination through localized breadcrumbs.
 * @aiUsage Render inside the settings route and SidebarProvider. */
export function SettingsBreadcrumbs() {
  const segment = usePathname().split("/").filter(Boolean)[1] ?? null;
  const t = useMessages(clientSettingsNavMessages);
  const tCommon = useMessages(clientCommonMessages);

  let pageTitle: string;
  if (!segment) {
    pageTitle = t.overview();
  } else if (SEGMENT_TITLE_KEYS[segment]) {
    pageTitle = t.format(SEGMENT_TITLE_KEYS[segment]);
  } else {
    // Fallback for any custom segment added downstream
    pageTitle = capitalize(segment.replace(/-/g, ' '));
  }

  return (
    <Breadcrumb aria-label={tCommon.breadcrumb()}>
      <BreadcrumbList>
        <BreadcrumbItem className="hidden md:block">
          {/* `render` swaps the default bare `<a>` for the localized `Link`, so this is a soft
              navigation instead of a full document load. */}
          <BreadcrumbLink render={<Link href="/settings" />}>{t.settings()}</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator className="hidden md:block" />
        <BreadcrumbItem>
          <BreadcrumbPage>{pageTitle}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
