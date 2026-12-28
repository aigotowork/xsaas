import type { ReactNode } from "react";
import type { LoaderFunctionArgs, RouteObject } from "react-router";
import type { QueryClient } from "@tanstack/react-query";
import type { BrowserOperationPolicy } from "@xsaas/saas-server/contracts/browser-operation.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { AdminNavigationLabels } from "./labels";

export interface AdminScreenInput {
  locale: Locale;
  params: Record<string, string> & { locale: Locale };
  searchParams: Record<string, string | string[] | undefined>;
  signal: AbortSignal;
  actor: { userId: string };
}

export interface AdminScreenModule {
  loadScreen(input: AdminScreenInput): Promise<ReactNode>;
}

export interface AdminScreenContribution {
  path: string;
  load?: () => Promise<AdminScreenModule>;
  createRoute?: (context: AdminRouteContext) => RouteObject;
  capability?: BrowserOperationPolicy["capability"];
  navigation?: { group: AdminNavigationGroup; label: ReactNode | ((labels: AdminNavigationLabels) => ReactNode) };
}

export interface AdminFeatureContribution {
  key: string;
  screens: readonly AdminScreenContribution[];
}

export interface AdminRouteContext {
  identity: string;
  queryClient: QueryClient;
  locale: Locale;
  actor: { userId: string };
  capabilities: Readonly<Record<NonNullable<BrowserOperationPolicy["capability"]>, boolean>>;
}

export interface AdminScreenLoaderInput {
  args: LoaderFunctionArgs;
  context: AdminRouteContext;
  screen: AdminScreenContribution;
}

export type AdminNavigationGroup = "customers" | "commerce" | "content" | "support" | "platform";
