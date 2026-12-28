/** @aiPurpose Share reason, request identity and optional target fields across staff billing commands. */
"use client";
import { clientAdminBillingMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useId } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { Button, Form, Input } from "antd";
import { BAN_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";

/** @aiPurpose Capture bounded staff intent and preserve idempotency identity. @aiUsage Inside a billing react-hook-form provider and an AntD layout-only Form. */
export function CommandFields({ onNew, disabled }: { onNew: () => void; disabled: boolean }) {
  const t = useMessages(clientAdminBillingMessages);
  const validation = useMessages(clientValidationMessages);
  const id = useId();
  const { control } = useFormContext<{ reason: string; requestKey: string }>();
  return (
    <>
      <Controller control={control} name="reason" render={({ field, fieldState }) => (
        <Form.Item label={t.reason()} htmlFor={`${id}-reason`} required validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(validation.format, fieldState.error?.message)}>
          <Input {...field} id={`${id}-reason`} maxLength={BAN_REASON_MAX_LENGTH} disabled={disabled} aria-invalid={fieldState.invalid} />
        </Form.Item>
      )} />
      <Controller control={control} name="requestKey" render={({ field, fieldState }) => (
        <Form.Item label={t.requestKey()} htmlFor={`${id}-key`} required validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(validation.format, fieldState.error?.message)}>
          <Input {...field} id={`${id}-key`} maxLength={128} disabled={disabled} aria-invalid={fieldState.invalid} />
        </Form.Item>
      )} />
      <p className="text-xs text-muted-foreground">{t.requestHelp()}</p>
      <Button htmlType="button" type="text" disabled={disabled} onClick={onNew}>{t.newOperation()}</Button>
    </>
  );
}

/** @aiPurpose Bind the shared resource scope editor to a staff form. @aiUsage Grant and adjustment form providers. */
export function BillingTargetField({ disabled }: { disabled: boolean }) {
  const validation = useMessages(clientValidationMessages);
  const { control } = useFormContext<{ target: BillingTarget }>();
  return <Controller control={control} name="target" render={({ field, fieldState }) => (
    <Form.Item validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(validation.format, fieldState.error?.message)}>
      <TargetFields value={field.value} onChange={field.onChange} disabled={disabled} />
    </Form.Item>
  )} />;
}

/** @aiPurpose Bind the shared optional UTC expiry to a staff form. @aiUsage Grant and adjustment form providers. */
export function BillingExpiryField({ disabled }: { disabled: boolean }) {
  const t = useMessages(clientAdminBillingMessages);
  const validation = useMessages(clientValidationMessages);
  const id = useId();
  const { control } = useFormContext<{ expiresAt: number | null }>();
  return <Controller control={control} name="expiresAt" render={({ field, fieldState }) => (
    <Form.Item label={t.expiresAt()} htmlFor={id} validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(validation.format, fieldState.error?.message)}>
      <Input id={id} type="datetime-local" name={field.name} onBlur={field.onBlur} ref={field.ref} disabled={disabled} value={utcDateInput(field.value)} onChange={(event) => field.onChange(readUtcDate(event.target.value))} aria-invalid={fieldState.invalid} />
    </Form.Item>
  )} />;
}

function TargetFields({ value, onChange, disabled }: { value: BillingTarget; onChange: (target: BillingTarget) => void; disabled: boolean }) {
  const t = useMessages(clientAdminBillingMessages);
  const id = useId();
  function changeResource(change: { kind?: string; id?: string }) {
    const resource = { kind: value.resource?.kind ?? "", id: value.resource?.id ?? "", ...change };
    onChange({ workspaceId: value.workspaceId, resource: resource.kind || resource.id ? resource : undefined });
  }
  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="mb-2 text-sm font-medium">{t.scope()}: {value.workspaceId}</legend>
      <Form.Item label={t.resourceKind()} htmlFor={`${id}-kind`}>
        <Input id={`${id}-kind`} value={value.resource?.kind ?? ""} maxLength={128} disabled={disabled} onChange={(event) => changeResource({ kind: event.target.value })} />
      </Form.Item>
      <Form.Item label={t.resourceId()} htmlFor={`${id}-resource`}>
        <Input id={`${id}-resource`} value={value.resource?.id ?? ""} maxLength={128} disabled={disabled} onChange={(event) => changeResource({ id: event.target.value })} />
      </Form.Item>
    </fieldset>
  );
}

/** @aiPurpose Convert millisecond UTC facts to a stable browser form value. @aiUsage Date controls labeled UTC. */
export function utcDateInput(value: number | null): string {
  return value === null ? "" : new Date(value).toISOString().slice(0, 16);
}

/** @aiPurpose Interpret date control text explicitly as UTC. @aiUsage Date controls labeled UTC. */
export function readUtcDate(value: string): number | null {
  return value ? Date.parse(`${value}Z`) : null;
}
