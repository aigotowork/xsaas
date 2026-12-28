"use client";
import { clientSettingsProfileMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { updateMeAction } from "@xsaas/app/generated/browser/profile.ts";
import { useEffect } from "react";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { userSettingsSchema, type UserSettingsSchema } from "@xsaas/saas-server/modules/identity/schemas/settings.schema.ts";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Skeleton } from "@xsaas/ui/components/feedback/skeleton.tsx";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";

type UserSettingsFormValues = UserSettingsSchema;

/** @aiPurpose Edit the signed-in profile with shared validation and HTTP feedback.
 * @aiUsage Render inside the authenticated settings workspace and FeatureValidationProvider. */
export function SettingsForm() {
  const router = useRouter()
  const t = useMessages(clientSettingsProfileMessages);

  const { execute: updateUserProfile } = useAppAction({
    action: updateMeAction,
    feedback: {
      loading: t.toastUpdating(),
      success: t.toastUpdateSuccess(),
      error: t.toastUpdateError(),
    },
    onSuccess: () => {
      router.refresh()
    }
  })

  const { session, isLoading } = useSessionStore();
  const form = useForm<UserSettingsFormValues>({
    resolver: zodResolver(userSettingsSchema),
    defaultValues: {
      firstName: session?.user.firstName ?? '',
      lastName: session?.user.lastName ?? '',
    },
  });

  useEffect(() => {
    form.reset({
      firstName: session?.user.firstName ?? '',
      lastName: session?.user.lastName ?? '',
    });
  }, [session])

  if (!session || isLoading) {
    return (
      <Card>
        <CardHeader>
          <div className="space-y-2">
            <Skeleton className="h-8 w-[200px]" />
            <Skeleton className="h-4 w-[300px]" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <Skeleton className="h-4 w-[100px]" />
                <Skeleton className="h-10 w-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-[100px]" />
                <Skeleton className="h-10 w-full" />
              </div>
            </div>

            <div className="space-y-2">
              <Skeleton className="h-4 w-[100px]" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-4 w-[200px]" />
            </div>

            <div className="flex justify-end">
              <Skeleton className="h-10 w-[100px]" />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  async function onSubmit(values: UserSettingsFormValues) {
    updateUserProfile({ body: values })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.cardTitle()}</CardTitle>
        <CardDescription>
          {t.cardDescription()}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid gap-6 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="firstName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t.firstNameLabel()}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="lastName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t.lastNameLabel()}</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>


            <FormItem>
              <FormLabel>{t.emailLabel()}</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  disabled
                  value={session.user.email ?? ''}
                />
              </FormControl>
              <FormDescription>
                {t.emailDescription()}
              </FormDescription>
              <FormMessage />
            </FormItem>

            <div className="flex justify-end">
              <Button type="submit">
                {t.saveButton()}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
