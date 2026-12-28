
import { publicSitePricingMessages } from "@xsaas/app/generated/i18n/messages.ts";
import "server-only";

import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@xsaas/ui/components/layout/accordion.tsx";
import { MARKDOWN_DIRECTIVES } from "@xsaas/saas-server/modules/content/policy/markdown-directives.ts";

const FAQ_KEYS = ["billing", "workspace", "addons", "trial", "access"] as const;

/** Answer billing questions from supported account flows without promising a discount or service level. */
export async function PricingFaq({ locale }: { locale: Locale }) {
  const t = await getMessages({ locale, module: publicSitePricingMessages });
  return (
    <section aria-labelledby="pricing-faq" className="grid gap-8 border-t pt-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
      <div className="flex flex-col gap-4">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-foreground">{t.faqEyebrow()}</p>
        <h2 id="pricing-faq" className="font-display text-3xl font-semibold tracking-tight">{t.faqTitle()}</h2>
        <p className="max-w-sm text-sm leading-7 text-muted-foreground">{t.faqDescription()}</p>
        <Link href="/contact" className="w-fit text-sm underline underline-offset-4">{t.contactAction()}</Link>
      </div>
      <Accordion type="single" collapsible>
        {FAQ_KEYS.map((key) => (
          <AccordionItem key={key} value={key}>
            <AccordionTrigger data-markdown={MARKDOWN_DIRECTIVES.unwrap} className="gap-4 text-left motion-reduce:transition-none motion-reduce:[&_svg]:transition-none">
              {t.format(`faq.${key}.question`)}
            </AccordionTrigger>
            <AccordionContent className="text-sm leading-7 text-muted-foreground">
              {t.format(`faq.${key}.answer`)}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
