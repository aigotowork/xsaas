/** @aiPurpose Keep sharing and customer reward mutations in small interactive islands. */
"use client";

import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { claimMyPromotionCheckInAction, redeemMyPromotionCodeAction } from "@xsaas/app/generated/browser/promotions.ts";
import { CopyIcon as Copy } from "@xsaas/ui/assets/families/icons/actions.ts";
import { PendingIcon as LoaderCircle } from "@xsaas/ui/assets/families/icons/feedback.ts";
import { toast } from "sonner";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { promotionCustomerRedemptionSchema, type PromotionCustomerRedemptionInput } from "@xsaas/saas-server/modules/promotion/schemas/promotion-customer.ts";
import { MAX_PROMOTION_CODE_LENGTH } from "@xsaas/saas-server/modules/promotion/schemas/code.ts";

const REDEMPTION_DRAFT_KEY = "promotion:redemption-draft";

/** @aiPurpose Copy the actual localized referral capture URL. @aiUsage Labels are translated by the server, so this island needs no new client catalog scope. */
export function PromotionShareButton({ url, label, copied, failed }: { url: string; label: string; copied: string; failed: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(copied);
    } catch {
      toast.error(failed);
    }
  }
  return <Button variant="outline" size="sm" onClick={copy}><Copy data-icon="inline-start" />{label}</Button>;
}

/** @aiPurpose Submit the selected check-in and refresh its native status. @aiUsage Disabled eligibility is a hint; the server reauthorizes and derives the period. */
export function PromotionCheckInButton({ campaignId, ruleKey, disabled, labels }: {
  campaignId: string;
  ruleKey: string;
  disabled: boolean;
  labels: PromotionMutationLabels;
}) {
  const router = useRouter();
  const action = useAppAction({
    action: claimMyPromotionCheckInAction,
    feedback: { error: labels.failed },
    onSuccess: ({ data }) => {
      if (data?.ok) {
        toast.success(labels.accepted);
      } else {
        toast.error(data && !data.ok ? labels.failures[data.error.code] ?? labels.failed : labels.failed);
      }
      router.refresh();
    },
  });
  return (
    <Button size="sm" disabled={disabled || action.isPending} onClick={() => action.execute({ body: { campaignId, ruleKey } })}>
      {action.isPending && <LoaderCircle data-icon="inline-start" className="animate-spin" />}
      {labels.submit}
    </Button>
  );
}

/** @aiPurpose Redeem with a retryable browser draft rather than generating a new key on every click. @aiUsage Preserve code/key across unknown responses and refresh; clear only after native acceptance. */
export function PromotionRedemptionForm({ labels }: { labels: PromotionMutationLabels & { code: string } }) {
  const router = useRouter();
  const attempt = useRef<PromotionCustomerRedemptionInput | null>(null);
  const form = useForm<PromotionCustomerRedemptionInput>({
    resolver: zodResolver(promotionCustomerRedemptionSchema),
    defaultValues: { code: "", requestKey: "" },
  });
  const action = useAppAction({
    action: redeemMyPromotionCodeAction,
    feedback: { error: false },
    onSuccess: ({ data }) => {
      if (data?.ok) {
        attempt.current = null;
        try {
          sessionStorage.removeItem(REDEMPTION_DRAFT_KEY);
        } catch {
          // Storage is optional; the in-memory key still protects retries in this mounted form.
        }
        form.reset();
        toast.success(labels.accepted);
        router.refresh();
      } else {
        form.setError("root", { message: data && !data.ok ? labels.failures[data.error.code] ?? labels.failed : labels.failed });
      }
    },
    onError: ({ error }) => form.setError("root", { message: error.serverError?.message || labels.failed }),
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    const code = form.getValues("code").trim();
    let draft = attempt.current;
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(REDEMPTION_DRAFT_KEY) ?? "null");
      const parsed = promotionCustomerRedemptionSchema.safeParse(saved);
      if (parsed.success && parsed.data.code === code) {
        draft = parsed.data;
      }
    } catch {
      // Browser storage can be denied; retain the mounted form's original key.
    }
    if (!draft || draft.code !== code) {
      draft = { code, requestKey: createRandomId() };
    }
    attempt.current = draft;
    form.setValue("requestKey", draft.requestKey);
    try {
      sessionStorage.setItem(REDEMPTION_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // The ref retains the same request identity until the native response is known.
    }
    void form.handleSubmit((input) => action.execute({ body: input }))(event);
  }

  return (
    <Form {...form}>
      <form method="post" onSubmit={submit} className="flex flex-col gap-3">
        <FormField control={form.control} name="code" render={({ field }) => (
          <FormItem>
            <FormLabel>{labels.code}</FormLabel>
            <FormControl><Input {...field} autoComplete="off" maxLength={MAX_PROMOTION_CODE_LENGTH} disabled={action.isPending} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        {form.formState.errors.root && <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
        <Button type="submit" disabled={action.isPending}>
          {action.isPending && <LoaderCircle data-icon="inline-start" className="animate-spin" />}
          {labels.submit}
        </Button>
      </form>
    </Form>
  );
}

interface PromotionMutationLabels {
  submit: string;
  accepted: string;
  failed: string;
  failures: Record<string, string>;
}
