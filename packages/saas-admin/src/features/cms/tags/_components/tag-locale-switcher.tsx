/** @aiPurpose Create missing tag translations while preserving the shared slug group and AI fallback feedback. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useRef, useState } from "react";
import { Alert, App } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { createTagTranslationAction } from "@xsaas/app/generated/browser/cms.ts";
import { CmsTranslationSwitcher } from "../../_components/cms-translation-switcher";
import { LOCALE_LABELS, type Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsTagLocaleSibling } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { useWarnAfterCmsWrite } from "../../_components/zone-purge-warning";

const TRANSLATION_FEEDBACK_KEY = "cms-tag-translation";

/** @aiPurpose Coordinate tag sibling creation with the existing action. @aiUsage Supply every sibling in the slug group to the shared translation Block. @aiBehavior A copied AI fallback is visible after navigation in the target editor. */
export function TagLocaleSwitcher({ slug, currentLocale, siblings }: TagLocaleSwitcherProps) {
  const t = useMessages(clientAdminCmsMessages);
  const { message } = App.useApp();
  const warnAfterCmsWrite = useWarnAfterCmsWrite();
  const router = useRouter();
  const [aiEnabled, setAiEnabled] = useState(true);
  const requestedAi = useRef(true);
  const [errorMessage, setErrorMessage] = useState<string>();
  const { execute, isExecuting } = useAction(createTagTranslationAction, {
    onError: ({ error }) => {
      const text = error.serverError?.message || t.translationCreateError();
      setErrorMessage(text);
      void message.error({ key: TRANSLATION_FEEDBACK_KEY, content: text });
    },
    onSuccess: ({ data }) => {
      if (!data) {
        const text = t.translationCreateError();
        setErrorMessage(text);
        void message.error({ key: TRANSLATION_FEEDBACK_KEY, content: text });
        return;
      }
      const copied = requestedAi.current && !data.aiTranslated;
      if (copied) {
        void message.warning({ key: TRANSLATION_FEEDBACK_KEY, content: t.translationCopyWarning() });
      } else {
        void message.success({ key: TRANSLATION_FEEDBACK_KEY, content: requestedAi.current ? t.translationCreatedAi() : t.translationCreated() });
      }
      warnAfterCmsWrite(data);
      router.push(`/admin/cms/tags/${data.id}${copied ? "?translation=copied" : ""}`);
    },
  });

  return <div className="flex flex-col gap-4">
    {errorMessage && <Alert type="error" showIcon message={errorMessage} />}
    <CmsTranslationSwitcher currentLocale={currentLocale} siblings={siblings}
      hrefForSibling={(sibling) => `/admin/cms/tags/${sibling.id}`}
      onCreate={(targetLocale) => {
        if (isExecuting) {
          return;
        }
        setErrorMessage(undefined);
        requestedAi.current = aiEnabled;
        void message.loading({ key: TRANSLATION_FEEDBACK_KEY, content: aiEnabled ? t.translating( { language: LOCALE_LABELS[targetLocale] }) : t.translationCreating(), duration: 0 });
        execute({ slug, sourceLocale: currentLocale, targetLocale, autoTranslate: aiEnabled });
      }} isExecuting={isExecuting} aiEnabled={aiEnabled} onAiEnabledChange={setAiEnabled} />
  </div>;
}

interface TagLocaleSwitcherProps {
  slug: string;
  currentLocale: Locale;
  siblings: CmsTagLocaleSibling[];
}
