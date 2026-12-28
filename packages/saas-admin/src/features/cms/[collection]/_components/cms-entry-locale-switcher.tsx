/** @aiPurpose Switch and create CMS entry translations while preserving the originating list scope. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useMessages } from "@xsaas/i18n/client.ts";

import { useState } from "react";
import { useNavigate } from "react-router";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { Alert, App } from "antd";
import { useFormContext } from "react-hook-form";
import type { CmsEntryFormInput } from "@xsaas/saas-server/modules/cms/schemas/entry.schema.ts";

import { createTranslationAction } from "@xsaas/app/generated/browser/cms.ts";
import { CmsTranslationSwitcher } from "../../_components/cms-translation-switcher";
import { LOCALE_LABELS, type Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsEntryLocaleSibling } from "@xsaas/saas-server/modules/cms/entry/index.ts";
import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { useWarnAfterCmsWrite } from "@xsaas/saas-admin/features/cms/_components/zone-purge-warning.tsx";

// Editor-header switcher: shows every enabled locale for this entry's (collection, slug) group — the one
// being edited, links to existing siblings, and create-buttons for the missing ones. Lets an admin see
// coverage and add a locale without leaving the entry (mirrors the table's globe menu).
/** @aiPurpose Switch and create CMS entry translations while preserving the originating list scope. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CmsEntryLocaleSwitcher({
  collection,
  slug,
  currentLocale,
  siblings,
  returnTo,
  onBeforeNavigate,
}: {
  collection: CollectionsUnion;
  slug: string;
  currentLocale: Locale;
  siblings: CmsEntryLocaleSibling[];
  returnTo: string;
  onBeforeNavigate: () => void;
}) {
  const t = useMessages(clientAdminCmsMessages);
  const warnAfterCmsWrite = useWarnAfterCmsWrite();
  const navigate = useNavigate();
  const [aiEnabled, setAiEnabled] = useState(true);
  const { message, modal } = App.useApp();
  const form = useFormContext<CmsEntryFormInput>();
  const [error, setError] = useState<string | null>(null);
  const messageKey = `cms-translation-${slug}`;

  const { execute, isExecuting } = useAction(createTranslationAction, {
    onError: () => {
      setError(t.translationCreateError());
      void message.error({ content: t.translationCreateError(), key: messageKey });
    },
    onSuccess: ({ data }) => {
      if (!data) {
        return;
      }
      if (aiEnabled && !data.aiTranslated) {
        void message.warning({ content: t.translationCopyWarning(), key: messageKey });
      } else {
        void message.success({ content: aiEnabled ? t.translationCreatedAi() : t.translationCreated(), key: messageKey });
      }
      warnAfterCmsWrite(data);
      onBeforeNavigate();
      void navigate(`/admin/cms/${collection}/${data.id}?${new URLSearchParams({ returnTo })}`);
    },
  });

  const createTranslation = (targetLocale: Locale) => {
    setError(null);
    void message.loading({ content: aiEnabled
      ? t.translating( { language: LOCALE_LABELS[targetLocale] })
      : t.translationCreating(), key: messageKey, duration: 0 });
    execute({ collection, slug, sourceLocale: currentLocale, targetLocale, autoTranslate: aiEnabled });
  };

  function handleCreate(targetLocale: Locale) {
    if (form.formState.isDirty) {
      modal.confirm({ title: t.confirmTitle(), content: t.unsavedChanges(), okText: t.leaveEditor(), cancelText: t.cancel(),
        onOk: () => createTranslation(targetLocale),
      });
      return;
    }
    createTranslation(targetLocale);
  }

  return (
    <>
    {error && <Alert type="error" showIcon message={error} />}
    <CmsTranslationSwitcher
      currentLocale={currentLocale}
      siblings={siblings}
      hrefForSibling={(sibling) => `/admin/cms/${collection}/${sibling.id}?${new URLSearchParams({ returnTo })}`}
      onNavigateSibling={(sibling) => { void navigate(`/admin/cms/${collection}/${sibling.id}?${new URLSearchParams({ returnTo })}`); }}
      onCreate={handleCreate}
      isExecuting={isExecuting}
      aiEnabled={aiEnabled}
      onAiEnabledChange={setAiEnabled}
    />
    </>
  );
}
