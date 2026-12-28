/** @aiPurpose Enter an optional discount and recover the saved catalog request despite fresh admission changes. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientBillingPlatformMessages, clientPromotionCustomerMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useEffect, useRef, useState, type RefObject } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { PendingIcon as LoaderCircle } from "@xsaas/ui/assets/families/icons/feedback.ts";
import { toast } from "sonner";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { DISCOUNT_RESOURCE_LIMITS } from "@xsaas/saas-server/modules/promotion/discounts/resources/limits.ts";
import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { BillingTarget, DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { catalogCheckoutStorageKey, listCatalogCheckoutDrafts, prepareCatalogCheckoutDraft, readCatalogCheckoutDraft, type CatalogCheckoutScope, type CheckoutDraftRead } from "@xsaas/saas-client/features/dashboard/billing/history/checkout-draft.ts";
import { startBillingCheckoutAction } from "@xsaas/app/generated/browser/billing.ts";

const checkoutCodeSchema = z.strictObject({ code: maxString(DISCOUNT_RESOURCE_LIMITS.codeLength) });

/** @aiPurpose Offer an exact product and retain saved recovery when fresh checkout is blocked. @aiUsage The action rechecks live authority; readiness is only a fresh UI hint. */
export function CatalogCheckoutButton({ target, productRef, name, canStart = true }: CatalogCheckoutButtonProps) {
  const userId = useSessionStore((state) => state.session?.user.id ?? null);
  if (!userId) {
    return null;
  }
  const scope = { userId, target, productRef };
  return <CatalogCheckoutForm key={catalogCheckoutStorageKey(scope)} scope={scope} name={name} canStart={canStart} />;
}

/** @aiPurpose Recover original product revisions no longer on sale. @aiUsage Exclude currently rendered product refs; this island creates no offers or provider reads. */
export function CatalogCheckoutRecovery({ target, offeredProducts }: { target: BillingTarget; offeredProducts: readonly DefinitionRef[] }) {
  const userId = useSessionStore((state) => state.session?.user.id ?? null);
  if (!userId) {
    return null;
  }
  return <SavedCheckoutRecovery key={JSON.stringify([userId, targetKey(target), offeredProducts])} userId={userId} target={target} offeredProducts={offeredProducts} />;
}

function CatalogCheckoutForm({ scope, name, canStart }: { scope: CatalogCheckoutScope; name: string; canStart: boolean }) {
  const t = useMessages(clientBillingPlatformMessages);
  const tPromotion = useMessages(clientPromotionCustomerMessages);
  const checkoutEnabled = usePublicConfigStore((state) => state.publicConfig?.isBillingCheckoutEnabled ?? false);
  const [draft, setDraft] = useState<CheckoutDraftRead | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const submitting = useRef(false);
  const form = useForm<z.infer<typeof checkoutCodeSchema>>({ resolver: zodResolver(checkoutCodeSchema), defaultValues: { code: "" } });
  const action = useCheckoutAction({ submitting, setFeedback });
  const { reset } = form;
  useEffect(() => {
    let stored: CheckoutDraftRead;
    try {
      stored = readCatalogCheckoutDraft({ scope, storage: window.sessionStorage });
    } catch {
      stored = { kind: "unavailable" };
    }
    setDraft(stored);
    if (stored.kind === "saved") {
      reset({ code: stored.command.discount?.code ?? "" });
    }
  }, [scope, reset]);

  function submit({ code }: z.infer<typeof checkoutCodeSchema>) {
    if (submitting.current || !draft || draft.kind === "invalid" || draft.kind === "unavailable") {
      return;
    }
    let prepared: ReturnType<typeof prepareCatalogCheckoutDraft>;
    try {
      prepared = prepareCatalogCheckoutDraft({ scope, storage: window.sessionStorage, code,
        canStart: canStart && checkoutEnabled, newRequestKey: () => createRandomId() });
    } catch {
      prepared = { ok: false, reason: "unavailable" };
    }
    if (!prepared.ok) {
      setFeedback(prepared.reason === "disabled" ? t.errorPurchaseUnavailable() : tPromotion.format(prepared.reason === "invalid" ? "checkoutDraftInvalid" : "checkoutStorageUnavailable"));
      return;
    }
    setDraft({ kind: "saved", command: prepared.command });
    reset({ code: prepared.command.discount?.code ?? "" });
    submitting.current = true;
    setFeedback(tPromotion.checkoutDraftSaved());
    const { workspaceId, ...body } = prepared.command;
    action.execute({ params: { teamId: workspaceId }, body });
  }

  const { saved, storageIssue, canSubmit } = checkoutFormState({ draft, canStart, checkoutEnabled });
  return <Form {...form}>
    <form method="post" onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-3">
      <CatalogCheckoutFields form={form} saved={saved} storageIssue={storageIssue} canSubmit={canSubmit} feedback={feedback}
        freshEnabled={canStart && checkoutEnabled} pending={action.isExecuting} />
      <Button type="submit" disabled={!canSubmit || action.isExecuting}>
        {action.isExecuting && <LoaderCircle data-icon="inline-start" className="animate-spin" />}
        {saved ? tPromotion.checkoutRetry() : t.purchase({ name })}
      </Button>
    </form>
  </Form>;
}

function CatalogCheckoutFields({ form, saved, storageIssue, canSubmit, feedback, freshEnabled, pending }: {
  form: UseFormReturn<z.infer<typeof checkoutCodeSchema>>; saved: boolean; storageIssue: CheckoutFormState["storageIssue"];
  canSubmit: boolean; feedback: string | null; freshEnabled: boolean; pending: boolean;
}) {
  const t = useMessages(clientBillingPlatformMessages);
  const tPromotion = useMessages(clientPromotionCustomerMessages);
  return <>
      <FormField control={form.control} name="code" render={({ field }) => <FormItem>
        <FormLabel>{tPromotion.discountCode()}</FormLabel>
        <FormControl><Input {...field} autoComplete="off" maxLength={DISCOUNT_RESOURCE_LIMITS.codeLength} readOnly={saved} disabled={!canSubmit || pending} /></FormControl>
        <FormDescription>{saved ? tPromotion.checkoutDraftSaved() : tPromotion.checkoutAutomaticDiscount()}</FormDescription>
        <FormMessage />
      </FormItem>} />
      {storageIssue && <p role="alert" className="text-sm text-destructive">{tPromotion.format(storageIssue === "invalid" ? "checkoutDraftInvalid" : "checkoutStorageUnavailable")}</p>}
      {!freshEnabled ? <p className="text-sm text-muted-foreground">{saved ? tPromotion.checkoutRecoveryOnly() : t.errorPurchaseUnavailable()}</p> : null}
      {feedback && <p role="status" className="text-sm text-muted-foreground">{feedback}</p>}
  </>;
}

function checkoutFormState({ draft, canStart, checkoutEnabled }: { draft: CheckoutDraftRead | null; canStart: boolean; checkoutEnabled: boolean }): CheckoutFormState {
  const saved = draft?.kind === "saved";
  const storageIssue = draft?.kind === "invalid" || draft?.kind === "unavailable" ? draft.kind : null;
  const canSubmit = Boolean(draft) && storageIssue === null && (saved || (canStart && checkoutEnabled));
  return { saved, storageIssue, canSubmit };
}

function useCheckoutAction({ submitting, setFeedback }: { submitting: RefObject<boolean>; setFeedback: (message: string) => void }) {
  const t = useMessages(clientBillingPlatformMessages);
  const tPromotion = useMessages(clientPromotionCustomerMessages);
  return useAction(startBillingCheckoutAction, {
    onSuccess: ({ data }) => {
      submitting.current = false;
      if (data && data.payment !== "pending") {
        setFeedback(t.status( { status: data.payment }));
        return;
      }
      if (data?.url) {
        setFeedback(tPromotion.checkoutDraftSaved());
        try {
          window.location.assign(data.url);
        } catch {
          setFeedback(tPromotion.checkoutUnconfirmed());
        }
      } else {
        setFeedback(tPromotion.checkoutUnconfirmed());
        toast(t.pendingNotice());
      }
    },
    onError: ({ error }) => {
      submitting.current = false;
      const message = error.serverError?.message ?? t.errorProviderUnavailable();
      setFeedback(`${message} ${tPromotion.checkoutUnconfirmed()}`);
      toast.error(message);
    },
  });
}

function SavedCheckoutRecovery({ userId, target, offeredProducts }: { userId: string; target: BillingTarget; offeredProducts: readonly DefinitionRef[] }) {
  const t = useMessages(clientPromotionCustomerMessages);
  const [saved, setSaved] = useState<ReturnType<typeof listCatalogCheckoutDrafts> | null>(null);
  useEffect(() => {
    try {
      setSaved(listCatalogCheckoutDrafts({ storage: window.sessionStorage, userId, target, excludeProducts: offeredProducts }));
    } catch {
      setSaved({ commands: [], issue: "unavailable" });
    }
  }, [userId, target, offeredProducts]);
  if (!saved || (saved.commands.length === 0 && !saved.issue)) {
    return null;
  }
  return <section className="flex flex-col gap-3">
    <h3 className="text-sm font-medium">{t.checkoutRecoveryTitle()}</h3>
    {saved.issue && <p role="alert" className="text-sm text-destructive">{t.format(saved.issue === "invalid" ? "checkoutDraftInvalid" : "checkoutStorageUnavailable")}</p>}
    {saved.commands.map((command) => <div key={command.requestKey} className="flex flex-col gap-2 rounded-lg border p-4">
      <p className="break-all text-sm">{command.productRef.id}@{command.productRef.revision}</p>
      <CatalogCheckoutButton target={target} productRef={command.productRef} name={command.productRef.id} canStart={false} />
    </div>)}
  </section>;
}

interface CheckoutFormState {
  saved: boolean;
  storageIssue: "invalid" | "unavailable" | null;
  canSubmit: boolean;
}

interface CatalogCheckoutButtonProps {
  target: BillingTarget;
  productRef: DefinitionRef;
  name: string;
  canStart?: boolean;
}
