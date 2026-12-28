"use client";
import { clientAuthTeamInviteMessages } from "@xsaas/app/generated/i18n/messages.ts";


// "use client" on purpose: not-found gets no `params`, so the locale comes from `AppIntlProvider`.
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { cn } from "@xsaas/ui/lib/utils.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

export default function NotFound() {
  const t = useMessages(clientAuthTeamInviteMessages);

  return (
    <div className="container mx-auto px-4 flex items-center justify-center min-h-screen">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t.notFoundTitle()}</CardTitle>
          <CardDescription>
            {t.notFoundDescription()}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col space-y-4">
            <p className="text-sm text-muted-foreground">
              {t.notFoundReasonsIntro()}
            </p>
            <ul className="text-sm text-muted-foreground list-disc list-inside space-y-1">
              <li>{t.notFoundReasonIncorrectUrl()}</li>
              <li>{t.notFoundReasonRevoked()}</li>
              <li>{t.notFoundReasonExpired()}</li>
            </ul>
            <div className="pt-4">
              <Link href="/dashboard" className={cn(buttonVariants(), "w-full")}>
                {t.goToDashboard()}
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
