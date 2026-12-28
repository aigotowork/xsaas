import { SITE_NAME } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { createExampleOperationContext } from "@xsaas/app/server/composition.ts";

/** @aiPurpose Render the actual public library before entering either React workspace.
 * @aiUsage The public host reads the same application use case in process; browser workspaces read it over HTTP. */
export default async function ExampleHomePage() {
  const [t, library] = await Promise.all([getMessages({ locale: DEFAULT_LOCALE, module: clientExampleMessages }), createExampleOperationContext().library.listArticles()]);
  return <main className="container mx-auto max-w-3xl space-y-6 p-6"><h1 className="text-3xl font-semibold">{SITE_NAME}</h1><nav className="flex gap-4"><a href="/dashboard/reading-list">{t.library()}</a><a href="/library/preview">{t.preview()}</a></nav><ul className="space-y-4">{library.articles.map((article) => <li key={article.id}><a className="underline" href={article.pathname}>{article.title}</a><p>{article.description}</p></li>)}</ul></main>;
}

