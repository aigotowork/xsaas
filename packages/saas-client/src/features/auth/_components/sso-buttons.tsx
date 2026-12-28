/** @aiPurpose Start configured identity providers and read their callback error from the framework URL. */
"use client";

import { useState } from "react";
import { useSearchParams } from "@xsaas/saas-client/runtime/navigation.tsx";

import type { AuthProvider } from "@xsaas/app/config/contracts.ts";
import { REDIRECT_AFTER_SIGN_IN } from "@xsaas/app/config/constants.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { GoogleLoginMark, GithubBrandMark } from "@xsaas/ui/assets/families/identity/index.ts";
import { LoadingIcon } from "@xsaas/ui/assets/families/icons/feedback.ts";
import { Alert, AlertDescription } from "@xsaas/ui/components/feedback/alert.tsx";
import { Skeleton } from "@xsaas/ui/components/feedback/skeleton.tsx";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { clientAuthCommonMessages, type ClientAuthCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getPathname } from "@xsaas/saas-client/runtime/navigation.tsx";
import { authClient } from "@xsaas/saas-server/modules/identity/auth/client.ts";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";

/** @aiPurpose Render available provider actions and callback feedback. @aiUsage Use on sign-in, signup and connected-account pages; callback query is read-only and needs no nuqs adapter. */
export default function SSOButtons({ isSignIn = false, mode = "sign-in", linkedProviderIds, providers }: SSOButtonsProps) {
  const publicConfig = usePublicConfigStore((store) => store.publicConfig);
  const [pendingProvider, setPendingProvider] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const callbackError = useSearchParams().get("error");
  const t = useMessages(clientAuthCommonMessages);
  const locale = useLocale();
  const availableProviders = providers ?? publicConfig?.authProviders;
  const isLinking = mode === "link";

  async function startProvider(provider: AuthProvider) {
    setPendingProvider(provider.id);
    setStartError(null);
    const callbackURL = getPathname({ href: isLinking ? "/settings/security" : REDIRECT_AFTER_SIGN_IN, locale });
    const errorCallbackURL = getPathname({ href: isLinking ? "/settings/security" : isSignIn ? "/sign-in" : "/sign-up", locale });
    try {
      const input = { provider: provider.id, callbackURL, errorCallbackURL };
      const result = isLinking ? await authClient.linkSocial(input) : await authClient.signIn.social(input);
      if (result.error) {
        setStartError(t.socialStartError({ provider: provider.name }));
        setPendingProvider(null);
      }
    } catch {
      setStartError(t.socialStartError({ provider: provider.name }));
      setPendingProvider(null);
    }
  }

  if (!availableProviders) {
    return <Skeleton className="w-full h-11" />;
  }

  const error = startError ?? socialCallbackError({ error: callbackError, messages: t });

  return (
    <div className="flex flex-col gap-3">
      {availableProviders.filter((provider) => !isLinking || !linkedProviderIds?.includes(provider.id)).map((provider) => renderProviderButton({
        provider, pendingProvider, isLinking, isSignIn, onStart: startProvider, messages: t,
      }))}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    </div>
  );
}

function socialCallbackError({ error, messages: t }: { error: string | null; messages: ClientAuthCommonMessages }) {
  if (!error) {
    return null;
  }
  if (error === "account_not_linked") {
    return t.socialAccountNotLinked();
  }
  if (["account_already_linked_to_different_user", "email_does_not_match"].includes(error)) {
    return t.socialLinkConflict();
  }
  return t.socialCallbackError();
}

function renderProviderButton({ provider, pendingProvider, isLinking, isSignIn, onStart, messages: t }: ProviderButtonProps) {
  const isPending = pendingProvider === provider.id;
  const ProviderMark = provider.id === "google" ? GoogleLoginMark : provider.id === "github" ? GithubBrandMark : null;
  const label = isPending ? t.connectingProvider({ provider: provider.name })
    : isLinking ? t.linkProvider({ provider: provider.name })
      : isSignIn ? t.signInWithProvider({ provider: provider.name }) : t.signUpWithProvider({ provider: provider.name });

  return (
    <Button
      key={provider.id}
      type="button"
      size="lg"
      className="w-full"
      disabled={pendingProvider !== null}
      aria-busy={isPending}
      onClick={() => { void onStart(provider); }}
    >
      {isPending ? <LoadingIcon className="animate-spin" aria-hidden="true" /> : ProviderMark ? <ProviderMark aria-hidden="true" /> : null}
      {label}
    </Button>
  );
}

interface SSOButtonsProps {
  isSignIn?: boolean;
  mode?: "sign-in" | "link";
  linkedProviderIds?: readonly string[];
  providers?: readonly AuthProvider[];
}

interface ProviderButtonProps {
  provider: AuthProvider;
  pendingProvider: string | null;
  isLinking: boolean;
  isSignIn: boolean;
  onStart: (provider: AuthProvider) => Promise<void>;
  messages: ClientAuthCommonMessages;
}
