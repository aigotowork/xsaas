/** @aiPurpose Present stale translation review and replacement through existing CMS actions. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useLocale, useMessages } from "@xsaas/i18n/client.ts";

import { useRevalidator } from "react-router";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { Alert, App, Button, Space } from "antd";
import { useState } from "react";

import { markTranslationReviewedAction, retranslateTranslationAction } from "@xsaas/app/generated/browser/cms.ts";
import type { TranslatableEntryField } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { useWarnAfterCmsWrite } from "@xsaas/saas-admin/features/cms/_components/zone-purge-warning.tsx";
// Editor banner shown when the entry being edited is a translation whose source has
// drifted. Offers a one-click re-translate (pulls the latest for the changed fields)
// and a "mark up to date" escape hatch for translations reconciled by hand.
/** @aiPurpose Present stale translation review and replacement through existing CMS actions. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CmsTranslationStaleBanner({
  entryId,
  staleFields,
  onContentReplaced,
}: {
  entryId: string;
  staleFields: TranslatableEntryField[];
  onContentReplaced: () => void;
}) {
  const t = useMessages(clientAdminCmsMessages);
  const locale = useLocale();
  const revalidator = useRevalidator();
  const warnAfterCmsWrite = useWarnAfterCmsWrite();
  const { message, modal } = App.useApp();
  const [error, setError] = useState<string | null>(null);
  const messageKey = `cms-stale-${entryId}`;

  // Show committed results before refreshing the context, which can remove this banner.
  const { executeAsync: retranslate, isExecuting: isRetranslating } = useAction(
    retranslateTranslationAction
  );
  const { executeAsync: markReviewed, isExecuting: isMarking } = useAction(
    markTranslationReviewedAction
  );

  const isBusy = isRetranslating || isMarking;
  const fieldLabels: Record<TranslatableEntryField, string> = {
    title: t.staleFieldTitle(),
    seoDescription: t.staleFieldSeo(),
    content: t.staleFieldContent(),
  };
  const fieldList = new Intl.ListFormat(locale).format(staleFields.map((field) => fieldLabels[field]));

  const handleRetranslate = async () => {
    setError(null);
    void message.loading({ content: t.retranslating(), key: messageKey, duration: 0 });
    try {
      const result = await retranslate({ id: entryId });
      if (result?.data) {
        warnAfterCmsWrite(result.data);
        void message.success({ content: t.translationUpdated(), key: messageKey });
        onContentReplaced();
        return;
      }
      setError(t.retranslateError());
      void message.error({ content: t.retranslateError(), key: messageKey });
    } catch {
      setError(t.retranslateError());
      void message.error({ content: t.retranslateError(), key: messageKey });
    }
  };

  const handleMarkReviewed = async () => {
    setError(null);
    void message.loading({ content: t.updatingEllipsis(), key: messageKey, duration: 0 });
    try {
      const result = await markReviewed({ id: entryId });
      if (result?.data) {
        void message.success({ content: t.markedCurrent(), key: messageKey });
        // Reviewing staleness leaves the current form values intact.
        void revalidator.revalidate();
        return;
      }
      setError(t.updateError());
      void message.error({ content: t.updateError(), key: messageKey });
    } catch {
      setError(t.updateError());
      void message.error({ content: t.updateError(), key: messageKey });
    }
  };

  return (
    <>
      {error && <Alert type="error" showIcon message={error} />}
      <Alert type="warning" showIcon message={t.staleTitle()}
        description={t.staleHelp( { fields: fieldList ? ` (${fieldList})` : "" })}
        action={<Space wrap>
          <Button size="small" loading={isRetranslating} disabled={isBusy} onClick={() => modal.confirm({
            title: t.retranslate(), content: t.retranslateConfirm(), okText: t.retranslate(), cancelText: t.cancel(), onOk: handleRetranslate,
          })}>{t.retranslate()}</Button>
          <Button size="small" loading={isMarking} disabled={isBusy} onClick={() => { void handleMarkReviewed(); }}>{t.markCurrent()}</Button>
        </Space>}
      />
    </>
  );
}
