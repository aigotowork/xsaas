"use client";
import { clientAuthCommonMessages, clientAuthVerifyEmailMessages } from "@xsaas/app/generated/i18n/messages.ts";


// "use client" on purpose: not-found gets no `params`, so the locale comes from `AppIntlProvider`.
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

export default function NotFound() {
  const t = useMessages(clientAuthVerifyEmailMessages);
  const tCommon = useMessages(clientAuthCommonMessages);

  return (
    <div className="container mx-auto px-4 flex items-center justify-center min-h-screen">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t.notFoundTitle()}</CardTitle>
          <CardDescription>
            {t.notFoundDescription()}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
            <li>{t.notFoundReasonExpired()}</li>
            <li>{t.notFoundReasonAlreadyVerified()}</li>
            <li>{t.notFoundReasonModified()}</li>
          </ul>

          <div className="space-y-2">
            <Link
              href="/sign-in"
              className={buttonVariants({ variant: "outline", className: "w-full" })}
            >
                {tCommon.signIn()}
            </Link>
            <Link
              href="/"
              className={buttonVariants({ variant: "outline", className: "w-full" })}
            >
                {t.goToHome()}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
