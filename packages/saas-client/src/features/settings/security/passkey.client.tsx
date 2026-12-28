"use client";

import { useState } from "react";
import type { Passkey } from "@better-auth/passkey";
import { toast } from "sonner";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Alert, AlertDescription } from "@xsaas/ui/components/feedback/alert.tsx";
import { ClientRelativeTime } from "@xsaas/saas-client/components/client-relative-time.tsx";
import { ConfirmDestructiveDialog } from "@xsaas/saas-client/components/confirm-destructive-dialog.tsx";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { clientSettingsSecurityMessages, type ClientSettingsSecurityMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { authClient } from "@xsaas/saas-server/modules/identity/auth/client.ts";
import { PASSKEY_AUTHENTICATOR_IDS } from "@xsaas/saas-server/runtime/utils/passkey-authenticator-ids.ts";

/** @aiPurpose Manage real native passkeys with recoverable loading and refusal states.
 * @aiUsage Render under the security message scope; Better Auth owns list subscriptions and mutations. */
export function PasskeysList() {
  const { data: passkeys, isPending, error, refetch } = authClient.useListPasskeys();
  const t = useMessages(clientSettingsSecurityMessages);

  return (
    <section aria-labelledby="passkeys-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 id="passkeys-heading" className="text-lg font-semibold">{t.passkeysHeading()}</h2>
          <p className="text-sm text-muted-foreground">{t.passkeysSubheading()}</p>
        </div>
        <PasskeyRegistrationButton />
      </div>

      {isPending && <p role="status" className="text-sm text-muted-foreground">{t.loadingPasskeys()}</p>}
      {!isPending && error && (
        <Alert variant="destructive">
          <AlertDescription>{t.errorLoadPasskeys()}</AlertDescription>
          <Button variant="outline" onClick={() => void refetch()}>{t.retry()}</Button>
        </Alert>
      )}
      {!isPending && !error && (
        <div className="flex flex-col gap-3">
          {passkeys?.map((passkey) => <PasskeyEntry key={passkey.id} passkey={passkey} />)}
          {passkeys?.length === 0 && <p className="text-sm text-muted-foreground">{t.emptyState()}</p>}
        </div>
      )}
    </section>
  );
}

function PasskeyRegistrationButton() {
  const [isRegistering, setIsRegistering] = useState(false);
  const t = useMessages(clientSettingsSecurityMessages);

  async function register() {
    setIsRegistering(true);
    try {
      const result = await authClient.passkey.addPasskey();
      if (result.error || !result.data) {
        toast.error(passkeyErrorMessage({ error: result.error, t, fallback: t.toastRegisterError() }));
        return;
      }
      toast.success(t.toastRegisterSuccess());
    } catch {
      toast.error(t.toastRegisterError());
    } finally {
      setIsRegistering(false);
    }
  }

  return (
    <Button onClick={register} disabled={isRegistering} className="w-full sm:w-auto">
      {isRegistering ? t.registering() : t.registerButton()}
    </Button>
  );
}

function PasskeyEntry({ passkey }: { passkey: Passkey }) {
  const [isDeleting, setIsDeleting] = useState(false);
  const locale = useLocale();
  const t = useMessages(clientSettingsSecurityMessages);
  const authenticator = passkey.aaguid
    ? (PASSKEY_AUTHENTICATOR_IDS as Record<string, string>)[passkey.aaguid]
    : null;

  async function deletePasskey() {
    setIsDeleting(true);
    try {
      const result = await authClient.passkey.deletePasskey({ id: passkey.id });
      if (result.error || !result.data?.status) {
        toast.error(passkeyErrorMessage({ error: result.error, t, fallback: t.toastDeleteError() }));
        return;
      }
      toast.success(t.toastDeleteSuccess());
    } catch {
      toast.error(t.toastDeleteError());
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="break-words text-base">
          {passkey.name || authenticator || t.unknownAuthenticator()}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">
          {passkey.createdAt && <ClientRelativeTime value={passkey.createdAt} locale={locale} />}
        </div>
        <ConfirmDestructiveDialog
          trigger={<Button size="sm" variant="destructive" disabled={isDeleting} />}
          triggerLabel={t.deletePasskey()}
          title={t.deletePasskeyConfirmTitle()}
          description={t.deletePasskeyConfirmDescription()}
          confirmLabel={t.deletePasskey()}
          pendingLabel={t.deletingPasskey()}
          onConfirm={deletePasskey}
        />
      </CardContent>
    </Card>
  );
}

function passkeyErrorMessage({ error, t, fallback }: {
  error: unknown;
  t: ClientSettingsSecurityMessages;
  fallback: string;
}) {
  const code = error && typeof error === "object" && "code" in error ? error.code : null;
  switch (code) {
    case "PASSKEY_LIMIT_REACHED":
      return t.errorPasskeyLimit();
    case "LAST_AUTH_METHOD":
    case "CANNOT_DELETE_LAST_PASSKEY":
      return t.errorDeleteLastPasskey();
    case "SESSION_NOT_FRESH":
    case "SESSION_REQUIRED":
    case "UNAUTHORIZED":
      return t.errorFreshSessionRequired();
    case "EMAIL_NOT_VERIFIED":
      return t.errorEmailNotVerified();
    case "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED":
    case "PREVIOUSLY_REGISTERED":
      return t.errorAlreadyRegistered();
    case "REGISTRATION_CANCELLED":
    case "ERROR_CEREMONY_ABORTED":
      return t.errorRegistrationCancelled();
    default:
      return fallback;
  }
}
