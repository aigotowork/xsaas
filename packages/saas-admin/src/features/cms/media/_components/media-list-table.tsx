"use client";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import { useAdminRead } from "@xsaas/saas-admin/runtime/use-admin-read.ts";

import { clientAdminCmsMessages, clientAdminCmsToolsMediaMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Read the native media page through cookie HTTP and preserve its table projection. */
import { Alert } from "antd";

import { useMessages } from "@xsaas/i18n/client.ts";
import { MediaTable } from "./media-table";

const MEDIA_PAGE_SIZE = 20;

/** @aiPurpose Load the requested media page with actual usage counts and totals. @aiUsage Render behind the media route's local Suspense. */
export function MediaListTable({ page }: MediaListTableProps) {
  const t = useMessages(clientAdminCmsToolsMediaMessages);
  const cmsT = useMessages(clientAdminCmsMessages);
  const result = useAdminRead({ key: ["cms-media", page], read: (signal) => browserActionClient.listCmsMedia({ page, limit: MEDIA_PAGE_SIZE }, { signal }).then((data) => ({ data, serverError: null })).catch((error: unknown) => {
    rethrowAdminAdmission(error);
    return { data: null, serverError: { message: error instanceof Error ? error.message : "" } };
  }) });
  const { data, serverError } = result;

  if (serverError || !data) {
    return <Alert type="error" showIcon message={serverError ? t.loadError( { message: serverError.message }) : cmsT.mediaLoadError()} />;
  }

  return <MediaTable media={data.media} pagination={data.pagination} />;
}

interface MediaListTableProps {
  page: number;
}
