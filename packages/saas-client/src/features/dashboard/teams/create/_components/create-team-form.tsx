/** @aiPurpose Collect and validate shared-team creation while preventing duplicate in-flight submits. */
"use client";
import { clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Textarea } from "@xsaas/ui/components/forms/textarea.tsx";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useFetchSession } from "@xsaas/saas-client/hooks/use-fetch-session.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { createTeamAction } from "@xsaas/app/generated/browser/teams.ts";
import { createTeamSchema, type CreateTeamSchema } from "@xsaas/saas-server/modules/identity/schemas/team.schema.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

type FormValues = CreateTeamSchema;

// Derive the DTO from the action itself so the shape stays in sync automatically.
type CreateTeamResult = NonNullable<Awaited<ReturnType<typeof createTeamAction>>>["data"];

function getCreatedTeamSlug(payload: CreateTeamResult): string | undefined {
  return payload?.slug;
}

/** @aiPurpose Create a shared workspace from validated form input.
 * @aiUsage Render inside the parent-gated team creation page; navigation awaits the authoritative mutation session read.
 * @aiBehavior An acknowledged creation cannot resubmit while membership loads or navigate after identity replacement or unmount. */
export function CreateTeamForm() {
  const t = useMessages(clientDashboardTeamsMessages);
  const router = useRouter();
  const fetchSession = useFetchSession();
  const session = useSessionStore((state) => state.session);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const { executeAsync: submitCreateTeam, isExecuting, hasSucceeded } = useAppAction({
    action: createTeamAction,
    feedback: {
      loading: t.toastCreating(),
      success: t.toastCreateSuccess(),
      error: t.toastCreateError(),
    },
    onSuccess: async ({ data }) => {
      const current = useSessionStore.getState().session;
      if (!active.current || !session || current?.id !== session.id || current.user.id !== session.user.id) {
        return;
      }
      await fetchSession({ reason: "mutation" });
      const refreshed = useSessionStore.getState().session;
      if (!active.current || !refreshed || refreshed.id !== session.id || refreshed.user.id !== session.user.id) {
        return;
      }
      const teamSlug = getCreatedTeamSlug(data);
      const teamPath = teamSlug ? `/dashboard/teams/${teamSlug}` : "/dashboard/teams";
      router.push(teamPath);
    }
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(createTeamSchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  function onSubmit(data: FormValues) {
    return submitCreateTeam({ body: data });
  }

  return (
    <Form {...form}>
      <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t.formNameLabel()}</FormLabel>
              <FormControl>
                <Input placeholder={t.formNamePlaceholder()} {...field} />
              </FormControl>
              <FormDescription>
                {t.formNameDescription()}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t.formDescriptionLabel()}</FormLabel>
              <FormControl>
                <Textarea
                  placeholder={t.formDescriptionPlaceholder()}
                  {...field}
                  value={field.value || ""}
                />
              </FormControl>
              <FormDescription>
                {t.formDescriptionHelp()}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" className="w-full" disabled={isExecuting || form.formState.isSubmitting || hasSucceeded}>
          {t.createTeam()}
        </Button>
      </form>
    </Form>
  );
}
