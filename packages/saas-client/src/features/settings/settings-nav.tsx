"use client";
import { clientSettingsNavMessages } from "@xsaas/app/generated/i18n/messages.ts";


type Route = string
import { Link, usePathname } from "@xsaas/saas-client/runtime/navigation.tsx";
import { ScrollArea } from "@xsaas/ui/components/layout/scroll-area.tsx";
import { AccountIcon as User, MobileIcon as Smartphone, PrivateIcon as Lock, ConnectionIcon as Plug } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { useMediaQuery } from "@xsaas/saas-client/hooks/viewport/useMediaQuery.ts";
import { Tabs, TabsList, TabsTrigger } from "@xsaas/ui/components/navigation/tabs.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { MessageCatalog } from "@xsaas/app/generated/i18n/catalog";

// Valid label keys under the `Client.Settings.Nav` message namespace, derived from
// the source catalog so this list stays in sync with the translations.
type SettingsNavKey = keyof MessageCatalog["Client"]["Settings"]["Nav"];

interface SettingsNavItem {
  titleKey: SettingsNavKey;
  href: Route;
  icon: React.ComponentType<{ className?: string }>;
}

const settingsNavItems: SettingsNavItem[] = [
  {
    titleKey: "profile",
    href: "/settings",
    icon: User,
  },
  {
    titleKey: "security",
    href: "/settings/security",
    icon: Lock,
  },
  {
    titleKey: "sessions",
    href: "/settings/sessions",
    icon: Smartphone,
  },
  {
    titleKey: "apiMcp",
    href: "/settings/api-mcp",
    icon: Plug,
  },
  {
    titleKey: "changePassword",
    href: "/forgot-password",
    icon: Lock,
  },
];

/** @aiPurpose Navigate among profile, credentials, sessions and security settings.
 * @aiUsage Render under the settings route with the active navigation provider. */
export function SettingsNav() {
  const pathname = usePathname();
  const isLgAndSmaller = useMediaQuery('LG_AND_SMALLER')
  const t = useMessages(clientSettingsNavMessages);

  const tabs = (
    <Tabs value={pathname}>
      <TabsList className="h-auto p-1">
        {settingsNavItems.map((item) => (
          <TabsTrigger
            key={item.href}
            value={item.href}
            nativeButton={false}
            render={<Link href={item.href} className="flex items-center gap-2" />}
          >
              <item.icon className="h-4 w-4" />
              {t.format(item.titleKey)}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );

  return (
    <div className="w-full flex items-center gap-4">
      {isLgAndSmaller ? (
        <ScrollArea
          scrollOrientation="horizontal"
          className="min-w-0 flex-1"
        >
          <div className="w-max whitespace-nowrap">{tabs}</div>
        </ScrollArea>
      ) : (
        <div className="min-w-0 flex-1 whitespace-nowrap">{tabs}</div>
      )}
    </div>
  );
}
