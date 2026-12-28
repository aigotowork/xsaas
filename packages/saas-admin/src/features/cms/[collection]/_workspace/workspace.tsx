/** @aiPurpose Contribute the existing CMS list/new/edit task to the one Admin data router. */
"use client";

import { Outlet, useLocation, useNavigation, type RouteObject, type ShouldRevalidateFunction } from "react-router";
import { Skeleton } from "antd";
import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import type { AdminRouteContext } from "@xsaas/saas-admin/composition/contracts.ts";
import { readAdminRoute } from "@xsaas/saas-admin/runtime/route-query.ts";
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";
import type { CmsCollectionWorkspaceInput, CmsEntryEditorInput } from "@xsaas/saas-server/modules/cms/schemas/entry.schema.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { AdminRouteError } from "@xsaas/saas-admin/runtime/route-data.tsx";
import { CmsCollectionQueryAdapter } from "./query-adapter";

/**
 * @aiPurpose Preserve collection loaders, history, shallow query state and native blockers within Admin.
 * @aiUsage Contribute once per installed collection; the application router owns locale basename and disposal.
 */
export function createCmsCollectionRoute({ collection, context }: { collection: string; context: AdminRouteContext }): RouteObject {
  if (!Object.hasOwn(cmsConfig.collections, collection)) {
    throw new Error(`Unknown CMS collection: ${collection}`);
  }
  const selectedCollection = collection as CollectionsUnion;
  return {
    path: `/admin/cms/${collection}`,
    element: <WorkspaceScreen collection={selectedCollection} />,
    errorElement: <AdminRouteError />,
    hydrateFallbackElement: <Skeleton active />,
    children: [
      {
        index: true,
        loader: ({ request }) => readAdminRoute({
          context, key: ["cms-collection", collection], request,
          read: (signal) => loadCollectionContext({ input: { collection: selectedCollection }, signal }),
        }),
        shouldRevalidate: revalidateWorkspaceData,
        lazy: async () => ({ Component: (await import("./list-screen")).CmsCollectionListScreen }),
      },
      {
        path: "new",
        lazy: async () => ({ Component: (await import("./editor-screen")).CmsNewEntryScreen }),
      },
      {
        path: ":entryId",
        loader: ({ params, request }) => readAdminRoute({
          context, key: ["cms-entry", collection, params.entryId], request,
          read: (signal) => loadEditorContext({ input: { collection: selectedCollection, id: params.entryId ?? "" }, signal }),
        }),
        shouldRevalidate: revalidateWorkspaceData,
        lazy: async () => ({ Component: (await import("./editor-screen")).CmsEditEntryScreen }),
      },
      { path: "*", loader: () => { throw new Response(null, { status: 404 }); } },
    ],
  };
}

/** @aiPurpose Read current list context through canonical cookie HTTP. @aiUsage The collection index loader invokes this; filters retain their bounded read. */
export async function loadCollectionContext({ input, signal }: { input: CmsCollectionWorkspaceInput; signal: AbortSignal }) {
  return browserActionClient.getCmsCollectionContext(input, { signal });
}

/** @aiPurpose Read a complete editor snapshot through canonical cookie HTTP. @aiUsage Entry transitions and explicit revalidation invoke this. */
export async function loadEditorContext({ input, signal }: { input: CmsEntryEditorInput; signal: AbortSignal }) {
  const data = await browserActionClient.getCmsEntryEditor(input, { signal });
  if (!data) {
    notFound();
  }
  return data;
}

function WorkspaceScreen({ collection }: { collection: CollectionsUnion }) {
  const navigation = useNavigation();
  const location = useLocation();
  const isChangingScreen = navigation.state === "loading" && navigation.location.pathname !== location.pathname;
  return <CmsCollectionQueryAdapter>{isChangingScreen ? <Skeleton active /> : <Outlet context={{ collection }} />}</CmsCollectionQueryAdapter>;
}

const revalidateWorkspaceData: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate;

