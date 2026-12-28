/** @aiPurpose Keep the full navigation editor behind its established lazy client boundary. */
"use client";

import { lazyComponent } from "@xsaas/saas-admin/runtime/lazy-component.tsx";
import { Skeleton } from "antd";
import type { CmsNavigationManagerProps } from "./cms-navigation-manager.impl.tsx";

const CmsNavigationManagerImpl = lazyComponent({ load: async () => (await import("./cms-navigation-manager.impl.tsx")).CmsNavigationManagerImpl, fallback: <Skeleton active paragraph={{ rows: 6 }} /> });

/** @aiPurpose Load the Ant Design navigation workbench on the client. @aiUsage Supply the existing server-read tree, entry models and configuration. */
export function CmsNavigationManager(props: CmsNavigationManagerProps) {
  return <CmsNavigationManagerImpl {...props} />;
}
