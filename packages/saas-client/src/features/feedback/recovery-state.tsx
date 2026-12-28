"use client";
import { clientPublicSiteDiscoveryMessages } from "@xsaas/app/generated/i18n/messages.ts";


/** @aiPurpose Give missing pages and unexpected failures one localized, actionable recovery surface. */
import { HomeIcon as Home } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { RetryIcon as RotateCw } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useTransition } from "react";

import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { Button, buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

/** @aiPurpose Offer safe exits and retry without exposing exception details. @aiUsage Render under an AppIntlProvider with the recovery messages; an error boundary may pass its reset callback. */
export function RecoveryState({ kind, onRetry }: RecoveryStateProps) {
  const t = useMessages(clientPublicSiteDiscoveryMessages);
  const router = useRouter();
  const [isRetrying, startRetrying] = useTransition();
  const isNotFound = kind === "not-found";

  function handleRetry() {
    // Vinext's initial segment-error response can omit the boundary reset callback.
    if (!onRetry) {
      window.location.reload();
      return;
    }

    startRetrying(() => {
      router.refresh();
      onRetry();
    });
  }

  return (
    <main className="container mx-auto flex min-h-[75svh] max-w-2xl items-center px-4 py-16">
      <Card className="w-full">
        <CardHeader className="gap-4">
          <Badge variant="outline" className="w-fit">
            {isNotFound ? t.notFoundLabel() : t.errorLabel()}
          </Badge>
          <CardTitle>
            <h1>{isNotFound ? t.notFoundTitle() : t.errorTitle()}</h1>
          </CardTitle>
          <CardDescription>
            {isNotFound ? t.notFoundDescription() : t.errorDescription()}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {!isNotFound && (
            <Button onClick={handleRetry} disabled={isRetrying}>
              <RotateCw data-icon="inline-start" />
              {isRetrying ? t.retrying() : t.retry()}
            </Button>
          )}
          <Link href="/" className={buttonVariants({ variant: isNotFound ? "default" : "outline" })}>
            <Home data-icon="inline-start" />
            {t.home()}
          </Link>
        </CardContent>
        <CardFooter className="flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">{t.helpDescription()}</p>
          <Link href="/feedback" className={buttonVariants({ variant: "link", className: "h-auto whitespace-normal px-0 text-left" })}>
            {t.feedback()}
          </Link>
        </CardFooter>
      </Card>
    </main>
  );
}

interface RecoveryStateProps {
  kind: "not-found" | "error";
  onRetry?: () => void;
}
