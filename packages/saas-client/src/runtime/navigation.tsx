"use client";

import { createContext, useContext, useMemo, type ComponentPropsWithRef, type ReactNode } from "react";
import { useLocation, useNavigate, useParams as useRouterParams } from "react-router";

import { useLocale } from "@xsaas/i18n/client.ts";
import { localizeHref } from "@xsaas/i18n/routing/localize-href.ts";
import { matchLocalePrefix, stripLocalePrefix } from "@xsaas/i18n/locale-prefix.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { invalidateClientReads } from "./completion";

export interface ClientNavigation {
  pathname: string;
  search: string;
  params?: Record<string, string | undefined>;
  push(href: string): void;
  replace(href: string): void;
  refresh(): void;
  back(): void;
  forward(): void;
  prefetch?(href: string): void;
  ownsPath?(pathname: string): boolean;
}

const NavigationContext = createContext<ClientNavigation | null>(null);

/** @aiPurpose Inject host navigation into reusable React features.
 * @aiUsage Supply framework navigation at a host boundary; SPA roots use RouterNavigationProvider. */
export function ClientNavigationProvider({ navigation, children }: { navigation: ClientNavigation; children: ReactNode }) {
  return <NavigationContext value={navigation}>{children}</NavigationContext>;
}

/** @aiPurpose Adapt the owning React Router to shared feature navigation.
 * @aiUsage Mount inside BrowserRouter; basename contains only the locale prefix. */
export function RouterNavigationProvider({ children, ownsPath = ownsAllPaths }: { children: ReactNode; ownsPath?: (pathname: string) => boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useRouterParams();
  const locale = useLocale();
  const navigation = useMemo<ClientNavigation>(() => ({
    pathname: location.pathname,
    search: location.search,
    params,
    push: (href) => {
      const destination = resolveClientDestination({ href, locale, ownsPath });
      if (destination.internal) {
        void navigate(destination.href);
      } else {
        window.location.assign(destination.href);
      }
    },
    replace: (href) => {
      const destination = resolveClientDestination({ href, locale, ownsPath });
      if (destination.internal) {
        void navigate(destination.href, { replace: true });
      } else {
        window.location.replace(destination.href);
      }
    },
    refresh: invalidateClientReads,
    back: () => { void navigate(-1); },
    forward: () => { void navigate(1); },
    ownsPath,
  }), [location.pathname, location.search, navigate, params, locale, ownsPath]);
  return <ClientNavigationProvider navigation={navigation}>{children}</ClientNavigationProvider>;
}

/** @aiPurpose Render locale-aware links through the active host or SPA navigator.
 * @aiUsage Use href for site paths; native modified clicks and external links retain browser behavior. */
export function Link({ href, locale: requestedLocale, prefetch: __prefetch, onClick, ...props }: LinkProps) {
  const activeLocale = useLocale();
  const navigation = useContext(NavigationContext);
  const locale = requestedLocale ?? activeLocale;
  const resolvedHref = getPathname({ href, locale });
  const nativeTarget = Boolean(props.target && props.target !== "_self");
  const download = props.download !== undefined && props.download !== false;
  function handleClick(event: React.MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (!navigation || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || nativeTarget || download || !href.startsWith("/") || href.startsWith("//") || locale !== activeLocale) {
      return;
    }
    event.preventDefault();
    navigation.push(href);
  }
  const owned = navigation?.ownsPath && !nativeTarget && !download && locale === activeLocale && resolveClientDestination({ href, locale, ownsPath: navigation.ownsPath }).internal;
  return <a {...props} href={resolvedHref} data-client-workspace-link={owned ? "true" : undefined} onClick={handleClick} />;
}

/** @aiPurpose Decide whether a destination belongs to the active locale and workspace.
 * @aiUsage Supply ownsPath; unowned and cross-locale paths require document navigation. */
export function resolveClientDestination({ href, locale, ownsPath }: { href: string; locale: Locale; ownsPath: (pathname: string) => boolean }) {
  if (!href.startsWith("/") || href.startsWith("//")) {
    return { href, internal: false };
  }
  const suffixIndex = href.search(/[?#]/);
  const pathname = suffixIndex < 0 ? href : href.slice(0, suffixIndex);
  const suffix = suffixIndex < 0 ? "" : href.slice(suffixIndex);
  const normalized = stripLocalePrefix(pathname) ?? pathname;
  const prefix = matchLocalePrefix(pathname);
  if (normalized !== pathname && prefix?.locale !== locale) {
    return { href, internal: false };
  }
  return ownsPath(normalized) ? { href: normalized + suffix, internal: true }
    : { href: getPathname({ href, locale }), internal: false };
}

function ownsAllPaths() {
  return true;
}

/** @aiPurpose Read the active feature navigation port.
 * @aiUsage Call under ClientNavigationProvider or RouterNavigationProvider. */
export function useRouter() {
  const navigation = useContext(NavigationContext);
  if (!navigation) {
    throw new Error("Client features require ClientNavigationProvider or ProductApp");
  }
  return navigation;
}

/** @aiPurpose Read the locale-free workspace pathname.
 * @aiUsage Call inside the active navigation provider. */
export function usePathname() {
  return useRouter().pathname;
}

/** @aiPurpose Read the current navigation query without importing a framework.
 * @aiUsage Call inside the active navigation provider; use the owning router for writes. */
export function useSearchParams() {
  const { search } = useRouter();
  return useMemo(() => new URLSearchParams(search), [search]);
}

/** @aiPurpose Resolve a site href with the selected locale helper.
 * @aiUsage Use for rendered destinations; external and already localized URLs retain canonical behavior. */
export function getPathname({ href, locale }: { href: string; locale: Locale }) {
  return localizeHref({ href, locale });
}

interface LinkProps extends Omit<ComponentPropsWithRef<"a">, "href"> {
  href: string;
  locale?: Locale;
  prefetch?: boolean;
}
