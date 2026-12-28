/** @aiPurpose Keep original grant/fulfillment identity during staff revocation and recovery. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientAdminBillingMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { FormProvider, useForm } from "react-hook-form";
import { Alert, App, Button, Form } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { billingRevokeSchema, type BillingRevokeInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { revokeBillingGrantAction } from "@xsaas/app/generated/browser/admin-billing.ts";
import { CommandFields } from "./command-fields";

/** @aiPurpose Reverse unused grant remainder while preserving held/consumed facts. @aiUsage Selected grant's contextual action. */
export function RevokeGrantForm({
  target,
  grantId,
  initialRequestKey,
}: {
  target: BillingTarget;
  grantId: string;
  initialRequestKey: string;
}) {
  const t = useMessages(clientAdminBillingMessages);
  const { message } = App.useApp();
  const form = useForm<BillingRevokeInput>({
    resolver: zodResolver(billingRevokeSchema),
    defaultValues: {
      target,
      grantId,
      reason: "",
      requestKey: initialRequestKey,
    },
  });
  const action = useAction(revokeBillingGrantAction, {
    onSuccess: () => {
      void message.success(t.success());
    },
    onError: ({ error }) => {
      void message.error(
        `${error.serverError?.code ?? ""}: ${error.serverError?.message || t.failure()}`,
      );
    },
  });
  return (
    <FormProvider {...form}>
      <form
        aria-label={t.revoke()}
        method="post"
        className="flex flex-col gap-3"
        onSubmit={form.handleSubmit((input) => action.execute(input))}
      >
        <p className="text-sm text-muted-foreground">{t.revokeHelp()}</p>
        <Form component={false} layout="vertical">
          <CommandFields
            disabled={action.isExecuting}
            onNew={() => {
              form.setValue("requestKey", createRandomId());
              action.reset();
            }}
          />
        </Form>
        <Button
          htmlType="submit"
          type="primary"
          danger
          loading={action.isExecuting}
          disabled={action.isExecuting}
        >
          {t.revoke()}
        </Button>
        {action.result.serverError && <Alert type="error" showIcon message={action.result.serverError.message} />}
        {action.result.data && (
          <pre
            className="overflow-auto rounded-md bg-muted p-3 text-xs"
            role="status"
          >
            {JSON.stringify(action.result.data, null, 2)}
          </pre>
        )}
      </form>
    </FormProvider>
  );
}

