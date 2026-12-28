/** @aiPurpose Preserve account, locale, appearance and sign-out tools in the Ant Design console. */
"use client";
import { clientSettingsNavMessages, clientSidebaruserMessages, clientThemeSwitchMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { App, Avatar, Button, Dropdown, type MenuProps } from "antd";
import { LanguageIcon as Globe, DesktopIcon as Monitor, DarkModeIcon as Moon, LightModeIcon as Sun, ProfileIcon as UserRound } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { NextIcon as ChevronRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { SignOutIcon as LogOut } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useTheme } from "next-themes";
import { useIsClient } from "usehooks-ts";
import { signOutAction } from "@xsaas/app/generated/browser/identity.ts";
import { useChangeLocale } from "@xsaas/saas-client/hooks/useChangeLocale.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { ENABLED_LOCALES, LOCALE_LABELS, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { Link, getPathname } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { getInitials } from "@xsaas/saas-server/runtime/utils/formatting/name-initials.ts";
import { useAdminShellConfiguration } from "@xsaas/saas-admin/composition/shell.tsx";

/** @aiPurpose Expose existing account operations with themed contextual feedback. @aiUsage Place in the console header under the session and Ant Design providers. */
export function AdminAccountMenu() {
  const { session, clearSession } = useSessionStore();
  const locale = useLocale();
  const t = useMessages(clientSidebaruserMessages);
  const themeT = useMessages(clientThemeSwitchMessages);
  const signOutT = useMessages(clientSettingsNavMessages);
  const { theme: appearance, setTheme } = useTheme();
  const isClient = useIsClient();
  const { changeLocale, isPending } = useChangeLocale();
  const { message } = App.useApp();
  const [signingOut, setSigningOut] = useState(false);
  const { accountLinks } = useAdminShellConfiguration();
  const user = session?.user;

  async function signOut() {
    setSigningOut(true);
    const dismiss = message.loading(signOutT.toastSigningOut(), 0);
    try {
      const { serverError } = await signOutAction();
      if (serverError) {
        throw new Error(serverError.message);
      }
      clearSession({ reason: "sign-out" });
      window.location.replace(getPathname({ href: "/", locale }));
    } catch (error) {
      void message.error(error instanceof Error ? error.message : signOutT.toastSignOutError());
    } finally {
      dismiss();
      setSigningOut(false);
    }
  }

  const items: MenuProps["items"] = [
    ...accountLinks.map((link) => ({ key: link.key, icon: link.icon, label: <Link href={link.href}>{link.label}</Link> })),
    ...(accountLinks.length ? [{ type: "divider" as const }] : []),
    {
      key: "appearance", label: t.changeTheme(), icon: <Sun size={16} />,
      children: [
        { key: "theme:system", label: themeT.system(), icon: <Monitor size={16} /> },
        { key: "theme:light", label: themeT.light(), icon: <Sun size={16} /> },
        { key: "theme:dark", label: themeT.dark(), icon: <Moon size={16} /> },
      ],
    },
    ...(ENABLED_LOCALES.length > 1 ? [{
      key: "locale", label: t.changeLanguage(), icon: <Globe size={16} />,
      children: ENABLED_LOCALES.map((value) => ({ key: `locale:${value}`, label: LOCALE_LABELS[value], disabled: isPending })),
    }] : []),
    { type: "divider" },
    { key: "sign-out", danger: true, disabled: signingOut, label: t.logOut(), icon: <LogOut size={16} /> },
  ];

  return (
    <Dropdown
      trigger={["click"]}
      autoFocus
      menu={{
        items,
        expandIcon: <ChevronRight size={12} aria-hidden="true" />,
        triggerSubMenuAction: "click",
        selectedKeys: [`locale:${locale}`, ...(isClient ? [`theme:${appearance ?? "system"}`] : [])],
        onClick: ({ key }) => {
          if (key.startsWith("theme:")) {
            setTheme(key.slice(6));
          } else if (key.startsWith("locale:")) {
            const nextLocale = key.slice(7);
            if (isKnownLocale(nextLocale)) {
              changeLocale(nextLocale);
            }
          } else if (key === "sign-out") {
            void signOut();
          }
        },
      }}
    >
      <Button type="text" loading={signingOut} title={user?.email ?? undefined}>
        <span className="sr-only">{t.account()}</span>
        <AccountIdentity session={session} />
      </Button>
    </Dropdown>
  );
}

function AccountIdentity({ session }: { session: ReturnType<typeof useSessionStore.getState>["session"] }) {
  const user = session?.user;
  const displayName = user?.firstName && user.lastName ? `${user.firstName} ${user.lastName}` : user?.email;
  return <>
        <Avatar size="small" src={user?.avatar || undefined} icon={!user ? <UserRound size={16} /> : undefined}>
          {getInitials(displayName ?? "")}
        </Avatar>
        <span className="hidden max-w-48 truncate sm:inline">{displayName}</span>
  </>;
}
