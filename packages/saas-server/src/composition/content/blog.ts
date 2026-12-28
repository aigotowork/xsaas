/** @aiPurpose Connect Blog reading and page policy for the current request. */
import "server-only";
import { cache } from "react";
import { createBlogReader, type BlogReader } from "@xsaas/saas-server/modules/content/blog/index.ts";
import { createApplicationContentService } from "./index";
import { createApplicationSeoPageService } from "../seo/index";

export const createApplicationBlogReader = cache(function createApplicationBlogReader(): BlogReader {
  return createBlogReader({ content: createApplicationContentService(), seo: createApplicationSeoPageService() });
});
