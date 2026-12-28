import "server-only";

import type { ContentRead } from "./contracts";
import { loadFileContentBody } from "./mdx/load";
import { FILE_CONTENT_COMPONENTS } from "./mdx/components";
import { CmsHtmlBody } from "@xsaas/saas-server/modules/content/rendering/components/cms-html-body.tsx";

export async function ContentBody({ body }: { body: ContentRead["body"] }) {
  if (!body) {
    return null;
  }
  if (body.format === "html") {
    return <CmsHtmlBody html={body.html} />;
  }
  const Component = await loadFileContentBody({ token: body.token });
  if (!Component) {
    throw new Error("Content body unavailable");
  }
  return <Component components={FILE_CONTENT_COMPONENTS} />;
}
