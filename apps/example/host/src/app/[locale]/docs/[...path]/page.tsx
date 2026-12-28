import { notFound } from "next/navigation";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { createExampleContent } from "@xsaas/app/server/content.ts";
import { loadFileContentText } from "@xsaas/saas-server/modules/content/mdx/runtime/index.ts";

/** @aiPurpose Serve the authored published article linked from both HTTP workspaces.
 * @aiUsage Resolve through the shared content service so drafts and unknown paths remain unavailable. */
export default async function ExampleArticlePage({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const result = await createExampleContent().readByPath({ collection: "docs", pathname: `/docs/${path.join("/")}`, locale: DEFAULT_LOCALE });
  if (result.kind !== "found" || result.value.body?.format !== "mdx") {
    notFound();
  }
  const text = await loadFileContentText({ token: result.value.body.token, locale: DEFAULT_LOCALE });
  return <main className="container mx-auto max-w-3xl space-y-6 p-6"><a href="/dashboard">←</a><h1 className="text-3xl font-semibold">{result.value.facts.title}</h1><p className="whitespace-pre-wrap">{text?.markdown}</p></main>;
}

