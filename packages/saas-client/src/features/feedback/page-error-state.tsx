"use client";
import { clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { WarningIcon as AlertTriangle } from "@xsaas/ui/assets/families/icons/feedback.ts";
import { RetryIcon as RotateCw } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useTransition } from "react";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";

/**
 * The "this section could not load" card. `message` is already localized by the server — an action's
 * `serverError.message`, or the boundary's fallback — so this renders it verbatim rather than
 * mapping error codes to copy a second time.
 *
 * Client-side only for the retry affordance: `onRetry` for an error boundary's `reset`, otherwise a
 * router refresh, which is what re-runs a failed server render.
 */
/** @aiPurpose Present a localized read failure with a retry action.
 * @aiUsage Pass the server message or localized fallback; onRetry overrides shared HTTP revalidation. */
export function PageErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const t = useMessages(clientErrorsMessages);
  const router = useRouter();
  const [isRetrying, startRetrying] = useTransition();

  function handleRetry() {
    startRetrying(() => {
      if (onRetry) {
        onRetry();
        return;
      }

      router.refresh();
    });
  }

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertTriangle className="size-4 text-destructive" />
          {t.pageErrorTitle()}
        </CardTitle>
        <CardDescription className="text-foreground/80">{message}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" size="sm" onClick={handleRetry} disabled={isRetrying}>
          <RotateCw className={`size-3.5 ${isRetrying ? "animate-spin" : ""}`} />
          {isRetrying ? t.retrying() : t.retry()}
        </Button>
      </CardContent>
    </Card>
  );
}
