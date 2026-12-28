"use client";

import { Navigate, Outlet, Route, Routes } from "react-router";
import { clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { REDIRECT_AFTER_SIGN_IN } from "@xsaas/app/config/constants.ts";
import { resolveSafePostAuthPath } from "@xsaas/i18n/routing/post-auth-target.ts";
import { isSharedWorkspaceCreationEnabled } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@xsaas/ui/components/navigation/sidebar.tsx";
import { Separator } from "@xsaas/ui/components/layout/separator.tsx";
import { ProductSessionRuntime, ProductSessionGate } from "@xsaas/saas-client/runtime/product-session.tsx";
import { useSearchParams } from "@xsaas/saas-client/runtime/navigation.tsx";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { AppSidebar } from "@xsaas/saas-client/features/shell/app-sidebar.tsx";
import { DashboardScreen } from "@xsaas/saas-client/features/dashboard/dashboard-screen.tsx";
import { TeamsScreen } from "@xsaas/saas-client/features/dashboard/teams/teams-screen.tsx";
import { TeamScreen } from "@xsaas/saas-client/features/dashboard/teams/team-screen.tsx";
import { CreateTeamForm } from "@xsaas/saas-client/features/dashboard/teams/create/_components/create-team-form.tsx";
import { BillingScreen } from "@xsaas/saas-client/features/dashboard/billing/billing-screen.tsx";
import { HistoryScreen } from "@xsaas/saas-client/features/dashboard/billing/history/history-screen.tsx";
import { PromotionsRoute } from "@xsaas/saas-client/features/dashboard/promotions/promotions-route.tsx";
import { NotificationsScreen } from "@xsaas/saas-client/features/notifications/notifications-screen.tsx";
import { ProfileScreen, ApiMcpScreen, SessionsScreen, SecurityScreen } from "@xsaas/saas-client/features/settings/settings-screens.tsx";
import { SettingsNav } from "@xsaas/saas-client/features/settings/settings-nav.tsx";
import { SettingsBreadcrumbs } from "@xsaas/saas-client/features/settings/settings-breadcrumbs.tsx";
import { PageHeader } from "@xsaas/saas-client/features/dashboard/components/page-header.tsx";
import { RecoveryState } from "@xsaas/saas-client/features/feedback/recovery-state.tsx";
import SignInPage from "@xsaas/saas-client/features/auth/sign-in/sign-in.client.tsx";
import SignUpPage from "@xsaas/saas-client/features/auth/sign-up/sign-up.client.tsx";
import ForgotPasswordPage from "@xsaas/saas-client/features/auth/forgot-password/forgot-password.client.tsx";
import ResetPasswordPage from "@xsaas/saas-client/features/auth/reset-password/reset-password.client.tsx";
import VerifyEmailPage from "@xsaas/saas-client/features/auth/verify-email/verify-email.client.tsx";
import TeamInvitePage from "@xsaas/saas-client/features/auth/team-invite/team-invite.client.tsx";

/** @aiPurpose Select the starter's product screens and preserve the existing URL hierarchy.
 * @aiUsage Mount only inside ProductApp; production host and Vite consume this same route composition. */
export function StarterRoutes() {
  return <><ProductSessionRuntime /><Routes>
    <Route element={<ProductWorkspace />}>
      <Route path="/dashboard" element={<DashboardScreen />} />
      <Route path="/dashboard/teams" element={<TeamsScreen />} />
      <Route path="/dashboard/teams/create" element={<CreateWorkspaceScreen />} />
      <Route path="/dashboard/teams/:teamSlug" element={<TeamScreen />} />
      <Route path="/dashboard/teams/:teamSlug/billing" element={<BillingScreen />} />
      <Route path="/dashboard/billing" element={<BillingScreen />} />
      <Route path="/dashboard/billing/history" element={<HistoryScreen />} />
      <Route path="/dashboard/promotions" element={<PromotionsRoute />} />
      <Route path="/notifications" element={<NotificationsScreen />} />
      <Route path="/settings" element={<SettingsWorkspace />}>
        <Route index element={<ProfileScreen />} />
        <Route path="api-mcp" element={<ApiMcpScreen />} />
        <Route path="sessions" element={<SessionsScreen />} />
        <Route path="security" element={<SecurityScreen />} />
      </Route>
    </Route>
    <Route path="/sign-in" element={<AuthenticationScreen kind="sign-in" />} />
    <Route path="/sign-up" element={<AuthenticationScreen kind="sign-up" />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/verify-email" element={<VerifyEmailPage />} />
    <Route path="/team-invite" element={<TeamInvitePage />} />
    <Route path="*" element={<RecoveryState kind="not-found" />} />
  </Routes></>;
}

/** @aiPurpose Delimit the product workspace's navigation ownership.
 * @aiUsage Host-native auth/OAuth/public/admin paths leave the production SPA through document navigation. */
export function ownsProductPath(pathname: string) {
  return ["/dashboard", "/settings", "/notifications"].some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

function ProductWorkspace() {
  const billingEnabled = usePublicConfigStore((state) => state.publicConfig?.isBillingEnabled ?? false);
  return <ProductSessionGate preserveReturnFragment><SidebarProvider><AppSidebar billingEnabled={billingEnabled} /><SidebarInset><Outlet /></SidebarInset></SidebarProvider></ProductSessionGate>;
}

function SettingsWorkspace() {
  return <>
    <header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-[[data-collapsible=icon]]/sidebar-wrapper:h-12">
      <div className="flex items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-2 h-4" />
        <SettingsBreadcrumbs />
      </div>
    </header>
    <div className="flex flex-col gap-6 p-4 md:p-8"><SettingsNav /><Outlet /></div>
  </>;
}

function CreateWorkspaceScreen() {
  const t = useMessages(clientDashboardTeamsMessages);
  if (!isSharedWorkspaceCreationEnabled()) {
    return <Navigate to="/dashboard" replace />;
  }
  return <><PageHeader items={[{ href: "/dashboard/teams", label: t.breadcrumb() }]} /><section className="container mx-auto flex flex-col gap-6 p-6"><h1 className="text-2xl font-semibold">{t.createTeam()}</h1><CreateTeamForm /></section></>;
}

function AuthenticationScreen({ kind }: { kind: "sign-in" | "sign-up" }) {
  const search = useSearchParams();
  const redirectPath = resolveSafePostAuthPath(search.get("redirect") ?? undefined) ?? REDIRECT_AFTER_SIGN_IN;
  return kind === "sign-in" ? <SignInPage redirectPath={redirectPath} /> : <SignUpPage redirectPath={redirectPath} />;
}
