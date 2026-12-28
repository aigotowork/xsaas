"use client";
import { clientAuthResetPasswordMessages } from "@xsaas/app/generated/i18n/messages.ts";


// "use client" on purpose: not-found gets no `params`, so the locale comes from `AppIntlProvider`.
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

export default function ResetPasswordNotFound() {
  const t = useMessages(clientAuthResetPasswordMessages);

  return (
    <div className="container mx-auto px-4 flex items-center justify-center min-h-screen">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t.invalidLinkTitle()}</CardTitle>
          <CardDescription>
            {t.invalidLinkDescription()}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/forgot-password"
            className={buttonVariants({ variant: "outline", className: "w-full" })}
          >
              {t.requestNewLink()}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
