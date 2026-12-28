import { notFound } from "next/navigation";
import { isEnabledLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientFieldnotesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";

export default async function FieldnotesHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isEnabledLocale(locale)) {
    notFound();
  }
  const t = await getMessages({ locale, module: clientFieldnotesMessages });
  return <main className="container mx-auto max-w-xl space-y-4 p-6">
    <h1 className="text-3xl font-semibold">{t.name()}</h1>
    <p>{t.description()}</p>
    <nav className="flex flex-wrap gap-4">
      <a href={localizedPathname({ pathname: "/workspace", locale })}>{t.notes()}</a>
      <a href={localizedPathname({ pathname: "/sign-up", locale })}>{t.signUp()}</a>
      <a href={localizedPathname({ pathname: "/admin", locale })}>{t.admin()}</a>
    </nav>
  </main>;
}
