/** @aiPurpose Submit one stable feedback command with optional contact email and explicit uncertain-result recovery. */
"use client";
import { createRandomUuid } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientFeedbackMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { zodResolver } from "@hookform/resolvers/zod";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useRef, useState } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";

import { Captcha } from "@xsaas/saas-client/features/shared/verification/captcha.tsx";
import { Alert, AlertDescription } from "@xsaas/ui/components/feedback/alert.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Textarea } from "@xsaas/ui/components/forms/textarea.tsx";
import { EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { FEEDBACK_MESSAGE_MAX_LENGTH, submitFeedbackSchema, type FeedbackFormInput, type SubmitFeedbackInput } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";

import { submitFeedbackAction } from "@xsaas/app/generated/actions/feedback.ts";

/** @aiPurpose Submit one anonymous or signed-in feedback command. @aiUsage The marketing route supplies locale/session context; uncertain retries retain the original input and key. */
export function FeedbackForm() {
  const t = useMessages(clientFeedbackMessages);
  const locale = useLocale();
  const { session } = useSessionStore();
  const attempt = useRef<{ input: SubmitFeedbackInput; userId: string | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const form = useForm<FeedbackFormInput, unknown, SubmitFeedbackInput>({
    resolver: zodResolver(submitFeedbackSchema),
    defaultValues: { submissionKey: "", message: "", contactEmail: "", sourcePath: null, locale },
  });
  const action = useAppAction({
    action: submitFeedbackAction,
    feedback: { success: t.successTitle(), error: t.unknown() },
    onSuccess: () => {
      attempt.current = null;
      form.reset();
      setNotice(null);
    },
    onError: ({ error }) => {
      const message = error.serverError?.message ?? t.unknown();
      setNotice(message);
    },
  });

  function send(input: SubmitFeedbackInput) {
    const userId = session?.userId ?? null;
    if (attempt.current && attempt.current.userId !== userId) {
      setNotice(t.identityChanged());
      return;
    }
    attempt.current ??= { input, userId };
    action.execute({ ...attempt.current.input, captchaToken: input.captchaToken });
  }

  return (
    <section className="container mx-auto flex max-w-2xl flex-col px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle>{action.hasSucceeded ? t.successTitle() : t.title()}</CardTitle>
          <CardDescription>{action.hasSucceeded ? t.successDescription() : t.description()}</CardDescription>
        </CardHeader>
        {action.hasSucceeded ? (
          <CardFooter><Button onClick={() => { action.reset(); form.reset({ submissionKey: "", message: "", contactEmail: "", sourcePath: null, locale }); }}>{t.another()}</Button></CardFooter>
        ) : (
          <CardContent>
            <Form {...form}>
              <form method="post" className="flex flex-col gap-6" onSubmit={(event) => {
                if (!form.getValues("submissionKey")) {
                  form.setValue("submissionKey", createRandomUuid());
                }
                void form.handleSubmit(send)(event);
              }}>
                <FeedbackFields form={form} locked={action.isPending || attempt.current !== null} />
                <Captcha onSuccess={(token) => form.setValue("captchaToken", token)} onExpire={() => form.setValue("captchaToken", "")} />
                {notice && <Alert><AlertDescription>{notice} {t.unknown()}</AlertDescription></Alert>}
                <FeedbackSubmitButton pending={action.isPending} retrying={attempt.current !== null} />
              </form>
            </Form>
          </CardContent>
        )}
      </Card>
    </section>
  );
}

function FeedbackSubmitButton({ pending, retrying }: { pending: boolean; retrying: boolean }) {
  const t = useMessages(clientFeedbackMessages);
  return <Button type="submit" disabled={pending}>{pending ? t.submitting() : retrying ? t.retry() : t.submit()}</Button>;
}

function FeedbackFields({ form, locked }: { form: UseFormReturn<FeedbackFormInput, unknown, SubmitFeedbackInput>; locked: boolean }) {
  const t = useMessages(clientFeedbackMessages);
  return <>
                <FormField control={form.control} name="message" render={({ field }) => (
                  <FormItem className="flex flex-col gap-2">
                    <FormLabel>{t.message()}</FormLabel>
                    <FormControl><Textarea {...field} maxLength={FEEDBACK_MESSAGE_MAX_LENGTH} rows={8} disabled={locked} required /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="contactEmail" render={({ field }) => (
                  <FormItem className="flex flex-col gap-2">
                    <FormLabel>{t.email()}</FormLabel>
                    <FormControl><Input {...field} value={field.value ?? ""} type="email" maxLength={EMAIL_MAX_LENGTH} disabled={locked} autoComplete="email" /></FormControl>
                    <FormDescription>{t.emailHint()}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )} />
  </>;
}
