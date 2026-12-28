
import { landingStackMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

const PLATFORM = [
  "Workers",
  "D1",
  "KV",
  "R2",
  "Images",
  "Queues",
  "Turnstile",
];

const FRAMEWORK = [
  "Next.js via Vinext",
  "React Server Components",
  "Drizzle ORM",
  "Better Auth",
  "Tailwind CSS",
  "Stripe",
];

export async function Stack({ locale }: { locale: Locale }) {
  const t = await getMessages({ locale, module: landingStackMessages });
  return (
    <section className="border-y border-border bg-card/40">
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-8">
        <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
          {t.heading()}
        </h2>
        <div className="mt-6 grid gap-8 md:grid-cols-2">
          <StackGroup heading={t.cloudflarePlatform()} items={PLATFORM} />
          <StackGroup heading={t.appFramework()} items={FRAMEWORK} />
        </div>
      </div>
    </section>
  );
}

function StackGroup({ heading, items }: { heading: string; items: string[] }) {
  return (
    <div>
      <h3 className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{heading}</h3>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((item) => (
          <li
            key={item}
            className="rounded-md border border-border bg-background px-3 py-1.5 font-mono text-sm text-foreground/80"
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
