/** @aiPurpose Render the selected locale marker without owning its SVG artwork. */
import { cn } from "@xsaas/ui/lib/utils.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { SemanticIcon } from "@xsaas/ui/assets/vectors/index.tsx";
import { EnglishLocaleMark, SpanishLocaleMark, ChineseLocaleMark } from "@xsaas/ui/assets/families/identity/locales.tsx";

interface LocaleFlagProps { locale: Locale; className?: string }
const LOCALE_MARKERS: Record<Locale, SemanticIcon> = { en: EnglishLocaleMark, es: SpanishLocaleMark, zh: ChineseLocaleMark };

/** @aiPurpose Show a decorative language marker. @aiUsage Pair with a readable locale label on the owning control. */
export function LocaleFlag({ locale, className }: LocaleFlagProps) {
  const Marker = LOCALE_MARKERS[locale];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex aspect-4/3 h-4 shrink-0 items-center overflow-hidden rounded-xs ring-1 ring-black/10 dark:ring-white/15",
        className
      )}
    >
      <Marker className="h-full w-full" role="presentation" />
    </span>
  )
}
