"use client";

import { useEffect, useMemo, useState, Suspense, Fragment, type ComponentType, type ReactNode } from "react";
import { createBrowserRouter, Outlet, useRevalidator, type RouteObject } from "react-router";
import { RouterProvider } from "react-router/dom";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "antd";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";

import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getClientMessages } from "@xsaas/i18n/client-messages.ts";
import { ADMIN_MESSAGE_NAMESPACES } from "@xsaas/i18n/client-namespaces.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { RouterNavigationProvider } from "@xsaas/saas-client/runtime/navigation.tsx";
import { FeatureValidationProvider } from "@xsaas/saas-client/runtime/feature-validation-provider.tsx";
import { browserHttpClient } from "@xsaas/saas-client/runtime/browser-http-client.ts";
import { subscribeClientReads } from "@xsaas/saas-client/runtime/completion.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { useFetchSession } from "@xsaas/saas-client/hooks/use-fetch-session.ts";

import { AdminConsoleProvider } from "./features/_components/console/console-provider";
import { AdminShell } from "./features/_components/admin-sidebar";
import { WorkspaceQueryAdapter } from "./runtime/workspace-query-adapter.tsx";
import { composeAdminFeatures } from "./composition/compose";
import { adminSessionBoundary } from "./runtime/session-boundary";
import { AdminRouteContent, AdminRouteError, loadAdminScreen } from "./runtime/route-data";
import { AdminEntryFeedback } from "./runtime/entry-feedback";
import type { AdminFeatureContribution, AdminRouteContext, AdminScreenContribution } from "./composition/contracts";

/**
 * @aiPurpose Mount a complete cookie-HTTP Admin SPA from explicitly selected management features.
 * @aiUsage Render the same component from a Vite root or a browser-only host boundary; the host still performs entry admission.
 * @aiBehavior Own locale resources, session bootstrap, query lifetime and one locale-basename data router.
 */
export function AdminApp(props: AdminAppProps) {
  return <AdminApplication key={props.locale} {...props} />;
}

function AdminApplication({ locale, features, capabilities, messages: selectedMessages, shell, queryAdapter, standalone }: AdminAppProps) {
  const [loadedMessages, setMessages] = useState<MessageTree | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);
  const queryClient = useMemo(() => new QueryClient(), []);
  useEffect(() => {
    let active = true;
    setMessages(null);
    setMessageError(null);
    if (!selectedMessages) {
      void getClientMessages({ locale, namespaces: ADMIN_MESSAGE_NAMESPACES }).then((value) => {
        if (active) {
          setMessages(value);
        }
      }).catch((error: unknown) => {
        if (active) {
          setMessageError(error instanceof Error ? error.message : String(error));
        }
      });
    }
    return () => {
      active = false;
      queryClient.clear();
    };
  }, [locale, queryClient, selectedMessages]);

  const messages = selectedMessages ?? loadedMessages;
  if (!messages) {
    return messageError ? <div role="alert">{messageError}</div> : <Skeleton active />;
  }
  return <AppIntlProvider locale={locale} messages={messages}>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange scriptProps={standalone ? { type: "text/plain" } : undefined}>
      <QueryClientProvider client={queryClient}>
        <AdminProviders>
          <AdminRouter locale={locale} features={features} capabilities={capabilities} shell={shell} queryAdapter={queryAdapter} standalone={standalone} />
          <Toaster closeButton />
        </AdminProviders>
      </QueryClientProvider>
    </ThemeProvider>
  </AppIntlProvider>;
}

function AdminProviders({ children }: { children: ReactNode }) {
  return <FeatureValidationProvider><AdminConsoleProvider>{children}</AdminConsoleProvider></FeatureValidationProvider>;
}

function AdminRouter({ locale, features, capabilities, shell, queryAdapter, standalone }: AdminAppProps) {
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const session = useSessionStore((state) => state.session);
  const sessionExit = useSessionStore((state) => state.sessionExit);
  useEffect(() => {
    if (sessionExit === "sign-out") {
      return;
    }
    const controller = new AbortController();
    const revision = useSessionStore.getState().sessionRevision;
    setReady(false);
    setFailure(false);
    void Promise.all([
      browserHttpClient.getBrowserSession({}, { signal: controller.signal }),
      browserHttpClient.getPublicConfig({}, { signal: controller.signal }),
    ]).then(([{ session: bootstrapSession }, publicConfig]) => {
      if (controller.signal.aborted) {
        return;
      }
      const state = useSessionStore.getState();
      // A sign-out or authoritative session update supersedes an older bootstrap read.
      if (state.sessionRevision === revision) {
        if (bootstrapSession) {
          state.hydrateSessionFromServer(bootstrapSession);
        } else {
          state.setSession(null);
        }
      }
      usePublicConfigStore.getState().setPublicConfig(publicConfig);
      setReady(true);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setFailure(true);
      }
    });
    return () => controller.abort();
  }, [locale, attempt, sessionExit]);

  if (!session && sessionExit === "sign-out") {
    return <Skeleton active />;
  }
  if (failure) {
    return <AdminEntryFeedback retry={{ run: () => setAttempt((value) => value + 1) }} />;
  }
  if (!ready) {
    return <Skeleton active />;
  }
  if (!session || session.user.role !== "admin") {
    return <AdminAdmissionRedirect locale={locale} signedIn={Boolean(session)} standalone={standalone} />;
  }
  const identity = adminSessionBoundary(session);
  return <AdminDataRouter key={identity} locale={locale} features={features} capabilities={capabilities} shell={shell} queryAdapter={queryAdapter} identity={identity} userId={session.user.id} />;
}

function AdminDataRouter({ locale, features, capabilities, shell, queryAdapter, identity, userId }: AdminAppProps & { identity: string; userId: string }) {
  const [router, setRouter] = useState<ReturnType<typeof createBrowserRouter> | null>(null);
  const queryClient = useQueryClient();
  useEffect(() => {
    const context: AdminRouteContext = { locale, capabilities, actor: { userId }, identity, queryClient };
    const screens = composeAdminFeatures({ features, context });
    const instance = createBrowserRouter(createAdminRoutes({ screens, context, shell, queryAdapter }), {
      basename: localizedPathname({ pathname: "/", locale }),
    });
    setRouter(instance);
    return () => {
      instance.dispose();
      queryClient.clear();
    };
  }, [locale, features, capabilities, shell, queryAdapter, identity, userId, queryClient]);
  return router ? <RouterProvider router={router} /> : <Skeleton active />;
}

function AdminAdmissionRedirect({ locale, signedIn, standalone }: { locale: Locale; signedIn: boolean; standalone?: boolean }) {
  const queryClient = useQueryClient();
  useEffect(() => {
    queryClient.clear();
    const { pathname, search, hash } = window.location;
    const signIn = standalone ? `/sign-in?${new URLSearchParams({ redirect: pathname + search + hash })}` : "/sign-in";
    const href = signedIn ? "/" : signIn;
    window.location.replace(localizedPathname({ pathname: href, locale }));
  }, [locale, signedIn, standalone, queryClient]);
  return <Skeleton active />;
}

/** @aiPurpose Materialize route ownership from the same selected screens used by navigation. @aiUsage Browser and memory-router integration tests consume this factory. */
export function createAdminRoutes({ screens, context, shell, queryAdapter }: {
  screens: readonly AdminScreenContribution[];
  context: AdminRouteContext;
  shell?: ComponentType<{ children: ReactNode }>;
  queryAdapter?: ComponentType<{ children: ReactNode }>;
}): RouteObject[] {
  return [{
    element: <AdminRoot screens={screens} shell={shell} queryAdapter={queryAdapter} />,
    errorElement: <AdminRouteError />,
    children: [
      ...screens.map((screen): RouteObject => screen.createRoute ? screen.createRoute(context) : {
        path: screen.path,
        loader: (args) => loadAdminScreen({ args, context, screen }),
        element: <AdminRouteContent />,
        errorElement: <AdminRouteError />,
        hydrateFallbackElement: <Skeleton active />,
      }),
      { path: "/admin/*", loader: () => { throw new Response(null, { status: 404 }); } },
    ],
  }];
}

function AdminRoot({ screens, shell: SelectedShell = Fragment, queryAdapter: QueryAdapter = WorkspaceQueryAdapter }: { screens: readonly AdminScreenContribution[]; shell?: ComponentType<{ children: ReactNode }>; queryAdapter?: ComponentType<{ children: ReactNode }> }) {
  return <RouterNavigationProvider ownsPath={ownsAdminPath}>
    <QueryAdapter><AdminSessionRuntime>
      <SelectedShell><AdminShell screens={screens}><Suspense fallback={<Skeleton active />}><Outlet /></Suspense></AdminShell></SelectedShell>
    </AdminSessionRuntime></QueryAdapter>
  </RouterNavigationProvider>;
}

function AdminSessionRuntime({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const revalidator = useRevalidator();
  const fetchSession = useFetchSession();
  useEffect(() => subscribeClientReads(() => {
    void queryClient.invalidateQueries({ queryKey: ["admin"] });
    void revalidator.revalidate();
  }), [queryClient, revalidator]);
  useEffect(() => {
    function onFocus() {
      if (document.visibilityState === "visible") {
        void fetchSession({ reason: "focus" });
      }
    }
    function onVisibility() {
      if (document.visibilityState === "visible") {
        void fetchSession({ reason: "visibility" });
      }
    }
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchSession]);
  return children;
}

function ownsAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

export interface AdminAppProps {
  locale: Locale;
  /** The independent development mount's document returns and client-only theme. */
  standalone?: boolean;
  messages?: MessageTree;
  shell?: ComponentType<{ children: ReactNode }>;
  queryAdapter?: ComponentType<{ children: ReactNode }>;
  features: readonly AdminFeatureContribution[];
  capabilities: AdminRouteContext["capabilities"];
}
