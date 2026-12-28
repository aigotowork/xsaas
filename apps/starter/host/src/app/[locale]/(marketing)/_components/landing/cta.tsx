"use client";
import { clientCommonMessages, clientLandingCtaMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useState } from "react";
import { ConfirmIcon as Check, CopyIcon as Copy } from "@xsaas/ui/assets/families/icons/actions.ts";
import { GithubBrandMark as GithubIcon } from "@xsaas/ui/assets/families/identity/index.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { GITHUB_REPO_URL } from "@xsaas/app/config/constants.ts";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { cn } from "@xsaas/ui/lib/utils.ts";

const CLONE_COMMAND = "git clone " + GITHUB_REPO_URL + ".git";

export function CallToAction() {
  const t = useMessages(clientLandingCtaMessages);
  const tCommon = useMessages(clientCommonMessages);
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(CLONE_COMMAND);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be unavailable in insecure contexts; fail quietly.
    }
  }

  return (
    <section className="bg-background pb-28 pt-4">
      <div className="mx-auto max-w-5xl px-6 lg:px-8">
        <div className="relative isolate overflow-hidden rounded-2xl border border-border bg-card px-6 py-14 text-center sm:px-12">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-grid opacity-40 mask-[radial-gradient(ellipse_at_center,black,transparent_70%)]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-24 left-1/2 -z-10 size-112 -translate-x-1/2 rounded-full bg-edge/15 blur-3xl"
          />

          <h2 className="font-display text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {t.titleLine1()}
            <br className="hidden sm:block" /> {t.titleLine2()}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-8 text-muted-foreground">
            {t.description()}
          </p>

          <div className="mx-auto mt-10 flex max-w-xl items-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-left font-mono text-sm">
            <span className="select-none text-edge">$</span>
            <code className="flex-1 truncate text-foreground">{CLONE_COMMAND}</code>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label={copied ? tCommon.copied() : t.copyAriaLabel()}
            >
              {copied ? (
                <Check className="size-4 text-edge" />
              ) : (
                <Copy className="size-4" />
              )}
              {copied ? tCommon.copied() : t.copy()}
            </button>
          </div>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className={cn(
                buttonVariants({ size: "lg" }),
                "group gap-2 bg-edge text-edge-foreground shadow-lg shadow-edge/20 transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-edge/90 hover:shadow-xl hover:shadow-edge/30 active:translate-y-0 active:scale-98 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
              )}
            >
              <GithubIcon className="size-5 transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-6 motion-reduce:transform-none" />
              {t.starOnGithub()}
            </a>
            <Link
              href="/sign-in"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
            >
              {t.exploreDemo()}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
