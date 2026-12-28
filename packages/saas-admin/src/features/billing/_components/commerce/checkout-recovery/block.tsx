/** @aiPurpose Keep local links, explicit provider inspection and exact command recovery in purchase context. */
"use client";
import { clientAdminBillingCommerceConsolecheckoutRecoveryMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useRef, useState } from "react";
import { ProDescriptions } from "@ant-design/pro-components";
import { Alert, Button, Card, Form, Input, Space, Tag, Typography } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import type { CheckoutLinkRecoveryResult, CheckoutRecoveryInspection, CheckoutRecoveryLocal, CheckoutRecoveryLookup } from "@xsaas/saas-server/modules/billing/commerce/recovery/contracts.ts";
import { inspectCheckoutRecoveryAction, readCheckoutRecoveryAction } from "@xsaas/app/generated/browser/admin-billing.ts";
import { CheckoutRecoveryInspectionView } from "./inspection";
import { CheckoutLinkRecoveryForm } from "./form";

/** @aiPurpose Keep local links, explicit provider inspection and exact command recovery in purchase context. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CheckoutRecoveryBlock({ initial, staffUserId, lookup }: { initial: CheckoutRecoveryLocal | null; staffUserId: string; lookup: CheckoutRecoveryLookup }) {
  const t = useMessages(clientAdminBillingCommerceConsolecheckoutRecoveryMessages);
  const [local, setLocal] = useState(initial);
  const [inspection, setInspection] = useState<CheckoutRecoveryInspection | null>(null);
  const [sessionHint, setSessionHint] = useState("");
  const [failed, setFailed] = useState(false);
  const [linkedReceipt, setLinkedReceipt] = useState<CheckoutLinkRecoveryResult | null>(null);
  const observation = useRef(0);
  const read = useAction(readCheckoutRecoveryAction);
  const inspect = useAction(inspectCheckoutRecoveryAction);
  async function refresh() {
    const token = ++observation.current;
    setFailed(false);
    try {
      const result = await read.executeAsync(lookup);
      if (token === observation.current) {
        setLocal(result?.data ?? null);
        setFailed(!result?.data);
      }
    } catch {
      if (token === observation.current) {
        setFailed(true);
      }
    }
  }
  async function inspectOriginal() {
    const token = ++observation.current;
    setInspection(null);
    setFailed(false);
    try {
      const result = await inspect.executeAsync({ ...lookup, ...(sessionHint ? { sessionId: sessionHint } : {}) });
      if (token === observation.current) {
        setInspection(result?.data ?? null);
        setFailed(!result?.data);
        if (result?.data) {
          setLocal(result.data.local);
        }
      }
    } catch {
      if (token === observation.current) {
        setFailed(true);
      }
    }
  }
  return <Card title={t.title()} data-checkout-recovery-purchase={lookup.purchaseId}>
    <Space direction="vertical" size="middle" className="w-full">
      <CheckoutRecoveryLocalView local={local} />
      <Typography.Paragraph type="secondary">{t.paymentIndependent()}</Typography.Paragraph>
      <Space wrap align="end">
        <Button loading={read.isExecuting} onClick={() => { void refresh(); }}>{t.refreshLocal()}</Button>
        <Form.Item label={t.sessionHint()} htmlFor="checkout-recovery-session-hint">
          <Input id="checkout-recovery-session-hint" value={sessionHint} maxLength={ID_MAX_LENGTH} onChange={(event) => setSessionHint(event.target.value)} />
        </Form.Item>
        <Button loading={inspect.isExecuting} disabled={!local} onClick={() => { void inspectOriginal(); }}>{t.inspect()}</Button>
      </Space>
      {failed && <Alert type="error" showIcon message={t.readFailure()} />}
      {inspection && <CheckoutRecoveryInspectionView inspection={inspection} />}
      <CheckoutLinkRecoveryForm key={JSON.stringify({ staffUserId, lookup })} lookup={lookup} staffUserId={staffUserId}
        verifiedSessionId={inspection?.resolution === "verified_original" ? inspection.sessionId : null}
        onRecovered={async (receipt) => {
          setLinkedReceipt(receipt);
          setInspection(null);
          await refresh();
        }} />
      {linkedReceipt && <CheckoutRecoveryConfirmation receipt={linkedReceipt} local={local} />}
    </Space>
  </Card>;
}

/** @aiPurpose Present local Checkout links independently from payment evidence. @aiUsage Purchase recovery region and isolated read-only previews. */
export function CheckoutRecoveryLocalView({ local }: { local: CheckoutRecoveryLocal | null }) {
  const t = useMessages(clientAdminBillingCommerceConsolecheckoutRecoveryMessages);
  if (!local) {
    return <Alert type="warning" showIcon message={t.readFailure()} />;
  }
  return <ProDescriptions column={{ xs: 1, sm: 2, xl: 3 }}>
    <ProDescriptions.Item label={t.linkLabel()}><Tag>{t.format(`links.${local.link}`)}</Tag></ProDescriptions.Item>
    <ProDescriptions.Item label={t.paymentLabel()}><Tag>{t.format(`facts.${local.paymentFacts.phase}`)}</Tag> {t.factCount( { count: local.paymentFacts.count, pending: local.paymentFacts.unprocessed })}</ProDescriptions.Item>
    <ProDescriptions.Item label={t.sessionId()}>{local.purchase.checkoutSessionId ?? t.notRecorded()}</ProDescriptions.Item>
    <ProDescriptions.Item label={t.admissionId()}>{local.admissionId ?? t.notRecorded()}</ProDescriptions.Item>
    <ProDescriptions.Item label={t.admissionSession()}>{local.admissionSessionId ?? t.notRecorded()}</ProDescriptions.Item>
  </ProDescriptions>;
}

function CheckoutRecoveryConfirmation({ receipt, local }: { receipt: CheckoutLinkRecoveryResult; local: CheckoutRecoveryLocal | null }) {
  const t = useMessages(clientAdminBillingCommerceConsolecheckoutRecoveryMessages);
  const confirmed = local?.purchase.checkoutSessionId === receipt.sessionId
    && (receipt.admissionId === null || local.admissionSessionId === receipt.sessionId);
  return <Alert type={confirmed ? "success" : "warning"} showIcon message={t.format(confirmed ? "localConfirmed" : "localUnconfirmed")} description={t.paymentIndependent()} />;
}
