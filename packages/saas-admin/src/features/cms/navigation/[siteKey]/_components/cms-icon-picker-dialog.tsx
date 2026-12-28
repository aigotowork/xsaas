/** @aiPurpose Search licensed icon sets and parse custom SVG uploads through the existing safe-actions. */
"use client";
import { clientAdminCmsToolsIconPickerMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useEffect, useRef, useState } from "react";
import { Alert, App, Button, Empty, Input, Modal, Spin, Tooltip, Upload } from "antd";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { parseCmsCustomIconAction, searchCmsIconsAction } from "@xsaas/app/generated/browser/cms.ts";
import { CmsIcon } from "@xsaas/ui/components/content/cms-icon.tsx";
import { CMS_ICON_SEARCH_QUERY_MAX_LENGTH, CMS_ICON_UPLOAD_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { CMS_ICON_SET_LABELS } from "@xsaas/saas-server/modules/cms/policy/cms-icons.ts";
import type { CmsIconBody } from "@xsaas/saas-server/modules/cms/model/index.ts";

const CMS_ICON_SEARCH_DEBOUNCE_MS = 300;
const SVG_UPLOAD_ACCEPT = ".svg,image/svg+xml";

/** @aiPurpose Carry all icon fields needed for preview and durable save. @aiUsage Preserve svg on uploaded selections until the server pins its sanitized body. */
export interface CmsIconSelection {
  key: string;
  icon: CmsIconBody;
  svg?: string;
}
/** @aiPurpose Define the lazy icon dialog contract. @aiUsage Supply already used icons and one selection event; the picker does not persist the tree. */
export interface CmsIconPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  usedIcons: CmsIconSelection[];
  onSelect: (selection: CmsIconSelection) => void;
}

/** @aiPurpose Provide themed search/upload interactions without changing icon validation. @aiUsage Loaded on the first picker open. @aiBehavior Stale search responses do not replace the current query's icons; errors remain in the dialog. */
export function CmsIconPickerDialog({ open, onOpenChange, usedIcons, onSelect }: CmsIconPickerProps) {
  const t = useMessages(clientAdminCmsToolsIconPickerMessages);
  const { message } = App.useApp();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [errorMessage, setErrorMessage] = useState<string>();
  const [searchResult, setSearchResult] = useState<{ query: string; data: IconSearchData }>();
  const activeQuery = useRef("");
  const { execute: searchIcons, isExecuting } = useAction(searchCmsIconsAction, {
    onSuccess: ({ data, input }) => {
      if (data && activeQuery.current === input.query) {
        setSearchResult({ query: input.query, data });
      }
    },
    onError: ({ error, input }) => {
      if (activeQuery.current === input.query) {
        const text = error.serverError?.message || t.searchError();
        setErrorMessage(text);
        void message.error(text);
      }
    },
  });
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), CMS_ICON_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    activeQuery.current = debouncedQuery;
    if (open && debouncedQuery) {
      setErrorMessage(undefined);
      searchIcons({ query: debouncedQuery });
    }
  }, [debouncedQuery, open, searchIcons]);

  function handleSelect(selection: CmsIconSelection) {
    onSelect(selection);
    onOpenChange(false);
  }
  const { execute: parseUpload, isExecuting: isUploading } = useAction(parseCmsCustomIconAction, {
    onSuccess: ({ data }) => {
      if (data && open) {
        handleSelect({ key: data.key, icon: data.icon, svg: data.svg });
      }
    },
    onError: ({ error }) => {
      const text = error.serverError?.message || t.uploadError();
      setErrorMessage(text);
      void message.error(text);
    },
  });
  async function handleFileChosen(file: File) {
    if (file.size > CMS_ICON_UPLOAD_MAX_LENGTH) {
      const text = t.uploadTooLarge( { limit: CMS_ICON_UPLOAD_MAX_LENGTH / 1024 });
      setErrorMessage(text);
      void message.error(text);
      return;
    }
    try {
      setErrorMessage(undefined);
      parseUpload({ label: file.name.replace(/\.svg$/i, "").trim() || "icon", svg: await file.text() });
    } catch {
      setErrorMessage(t.uploadError());
      void message.error(t.uploadError());
    }
  }
  const groups = searchResult?.query === debouncedQuery ? searchResult.data.groups : [];

  return <Modal title={t.title()} open={open} onCancel={() => onOpenChange(false)} footer={null} width={720}>
    <p>{t.description()}</p>
    <div className="flex flex-col gap-4">
      {errorMessage && <Alert type="error" showIcon message={errorMessage} />}
      <div className="flex flex-wrap gap-2">
        <Input autoFocus value={query} maxLength={CMS_ICON_SEARCH_QUERY_MAX_LENGTH} aria-label={t.searchPlaceholder()}
          placeholder={t.searchPlaceholder()} onChange={(event) => setQuery(event.target.value)} className="min-w-0 flex-1" />
        <Upload accept={SVG_UPLOAD_ACCEPT} maxCount={1} showUploadList={false} disabled={isUploading}
          beforeUpload={(file) => {
            void handleFileChosen(file);
            return Upload.LIST_IGNORE;
          }}>
          <Button loading={isUploading} disabled={isUploading}>{t.uploadSvg()}</Button>
        </Upload>
      </div>
      {usedIcons.length > 0 && <section className="flex flex-col gap-2">
        <h3>{t.usedIcons()}</h3>
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
          {usedIcons.map((selection) => <CmsIconButton key={selection.key} selection={selection} onSelect={handleSelect} />)}
        </div>
      </section>}
      <div className="max-h-80 min-h-56 overflow-y-auto">
        {!debouncedQuery ? <Empty description={t.searchHint()} /> : isExecuting ? <Spin className="flex justify-center p-8" />
          : groups.length === 0 ? <Empty description={t.noMatches( { query: debouncedQuery })} />
          : <div className="flex flex-col gap-4">{groups.map((group) => <section key={group.prefix} className="flex flex-col gap-2">
            <h3>{CMS_ICON_SET_LABELS[group.prefix]}</h3>
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">{group.icons.map((icon) => <CmsIconButton key={icon.key}
              selection={{ key: icon.key, icon: { markup: icon.markup } }} onSelect={handleSelect} />)}</div>
          </section>)}</div>}
      </div>
    </div>
  </Modal>;
}

function CmsIconButton({ selection, onSelect }: CmsIconButtonProps) {
  const t = useMessages(clientAdminCmsToolsIconPickerMessages);
  return <Tooltip title={selection.key}><Button aria-label={t.chooseIcon( { key: selection.key })}
    onClick={() => onSelect(selection)} icon={<CmsIcon icon={selection.icon} className="size-5" />} /></Tooltip>;
}

interface CmsIconButtonProps {
  selection: CmsIconSelection;
  onSelect: (selection: CmsIconSelection) => void;
}
type IconSearchData = NonNullable<NonNullable<Awaited<ReturnType<typeof searchCmsIconsAction>>>["data"]>;
