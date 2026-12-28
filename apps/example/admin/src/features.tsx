import type { AdminFeatureContribution } from "@xsaas/saas-admin/composition/contracts.ts";
import { Navigate } from "react-router";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";

export const exampleAdminFeatures: readonly AdminFeatureContribution[] = [{
  key: "workspace-library",
  screens: [
    { path: "/admin", createRoute: () => ({ path: "/admin", element: <Navigate to="/admin/library" replace /> }) },
    { path: "/admin/library", navigation: { group: "content", label: <LibraryNavigationLabel /> }, load: () => import("./library-screen.tsx") },
  ],
}];

function LibraryNavigationLabel() {
  const t = useMessages(clientExampleMessages);
  return t.staffLibrary();
}

