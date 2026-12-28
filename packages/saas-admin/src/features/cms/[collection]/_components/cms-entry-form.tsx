/** @aiPurpose Compose CMS authoring and publishing while retaining the existing form and mutation contracts. */
"use client";
import { clientAdminCmsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useLocale, useMessages } from "@xsaas/i18n/client.ts";

import { useEffect, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useRevalidator } from "react-router";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { Controller, FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createCmsEntryAction, updateCmsEntryAction, generateSeoDescriptionAction, listCmsTagsAction, createCmsTagAction, getCmsEntryVersionCountAction } from "@xsaas/app/generated/browser/cms.ts";

import { cmsEntryFormSchema, type CmsEntryFormData, type CmsEntryFormInput } from "@xsaas/saas-server/modules/cms/schemas/entry.schema.ts";
import { ClientRelativeTime } from "@xsaas/saas-client/components/client-relative-time.tsx";
import { Alert, App, Badge, Button, Card, Descriptions, Empty, Form, Input, Select, Skeleton, Space, Tag, Typography } from "antd";
import { lazyComponent } from "@xsaas/saas-admin/runtime/lazy-component.tsx";
import { HistoryIcon as History } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { SaveIcon as Save } from "@xsaas/ui/assets/families/icons/actions.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { CmsEditorLayout } from "./layouts/cms-editor-layout";
import { generateSlug } from "@xsaas/saas-server/runtime/utils/slugify.ts";
import type { GetCmsCollectionResult, TranslatableEntryField } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { useWorkspaceLeaveGuard } from "../_workspace/use-workspace-leave-guard";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { type FieldConfig, zodSchemaToFieldConfigs } from "@xsaas/saas-server/modules/cms/configuration/zod-to-field-config.ts";
import { getCmsStatusLabel } from "../../_components/cms-entry-status-badge";
import { CmsEntryMetadata } from "./cms-entry-metadata";
import { CMS_ENTRY_STATUS_CONFIG } from "@xsaas/saas-server/modules/cms/configuration/cms-entry-status-config.ts";
import { CmsTranslationStaleBanner } from "./cms-translation-stale-banner";
import { FeaturedImageUpload } from "./featured-image-upload";
import { VersionHistory } from "./version-history";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { getCmsCollectionNavigationKey } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";
import { toEditableTiptapDoc } from "@xsaas/ui/editor/utilities/content.ts";
import { useWarnAfterCmsWrite } from "@xsaas/saas-admin/features/cms/_components/zone-purge-warning.tsx";
import "./cms-entry-form.css";

const ENTRY_SAVE_MESSAGE_KEY = "cms-entry-save";
const ENTRY_FORM_ID = "cms-entry-form";

// TipTap and ProseMirror are ~744 KiB of client references. Vinext preloads every client
// reference on a cold isolate, so a static import here costs public pages CPU they never use.
const SimpleEditor = lazyComponent({ load: async () => (await import("@xsaas/saas-admin/features/cms/_components/editor/simple/simple-editor.tsx")).SimpleEditor, fallback: <Skeleton active title={false} paragraph={{ rows: 8 }} /> });

/** @aiPurpose Own authoring values, dirty baselines, save feedback and guarded entry navigation. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CmsEntryForm({
  collection,
  navigationPublicUrl = null,
  mode,
  entry,
  pageTitle,
  pageSubtitle,
  returnTo,
  context,
  staleFields,
}: CmsEntryFormProps) {
  const t = useMessages(clientAdminCmsMessages);
  const validationT = useMessages(clientValidationMessages);
  const { message } = App.useApp();
  const [error, setError] = useState<string | null>(null);
  const warnAfterCmsWrite = useWarnAfterCmsWrite();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const isSlugManuallyEditedRef = useRef(false);
  const leaveGuardBypassRef = useRef(false);
  const resetFromServerRef = useRef(false);

  const collectionDefinition = cmsConfig.collections[collection as CollectionsUnion];
  const customFields = useMemo(() => {
    if (
      !collectionDefinition ||
      !("fieldsSchema" in collectionDefinition) ||
      !collectionDefinition.fieldsSchema
    ) {
      return [];
    }
    return zodSchemaToFieldConfigs(collectionDefinition.fieldsSchema);
  }, [collectionDefinition]);

  const defaultFieldValues = useMemo(
    () => withCustomFieldKeys({ fields: entry?.fields, customFields }),
    [customFields, entry?.fields]
  );

  const form = useForm<CmsEntryFormInput, unknown, CmsEntryFormData>({
    resolver: zodResolver(cmsEntryFormSchema),
    defaultValues: getCmsEntryFormDefaultValues({ defaultFieldValues, entry, mode }),
  });

  const statusValue = form.watch("status");
  useEffect(() => {
    if (resetFromServerRef.current && entry) {
      resetFromServerRef.current = false;
      form.reset(getCmsEntryFormDefaultValues({ defaultFieldValues, entry, mode }));
    }
  }, [defaultFieldValues, entry, form, mode]);
  const getSavedFormValues = useCallback(
    ({
      savedEntry,
      input,
    }: {
      savedEntry: Pick<
        GetCmsCollectionResult,
        "title" | "slug" | "content" | "seoDescription" | "status" | "publishedAt" | "fields" | "featuredImageId"
      >;
      input: Partial<CmsEntryFormInput>;
    }): CmsEntryFormInput => ({
      title: savedEntry.title,
      slug: savedEntry.slug,
      content: toEditableTiptapDoc(savedEntry.content),
      seoDescription: savedEntry.seoDescription || "",
      status: savedEntry.status,
      publishedAt: toFormDate(savedEntry.publishedAt),
      tagIds: input.tagIds || [],
      fields: withCustomFieldKeys({
        fields: (savedEntry.fields as Record<string, unknown> | null) || input.fields,
        customFields,
      }),
      featuredImageId: savedEntry.featuredImageId || undefined,
    }),
    [customFields]
  );

  const { execute: createEntry, isExecuting: isCreating } = useAction(createCmsEntryAction, {
    onError: () => {
      setError(t.entryCreateError());
      void message.error({ content: t.entryCreateError(), key: ENTRY_SAVE_MESSAGE_KEY });
    },
    onExecute: () => {
      setError(null);
      void message.loading({ content: t.entryCreating(), key: ENTRY_SAVE_MESSAGE_KEY, duration: 0 });
    },
    onSuccess: ({ data, input }) => {
      void message.success({ content: t.entryCreated(), key: ENTRY_SAVE_MESSAGE_KEY });
      warnAfterCmsWrite(data);
      form.reset(getSavedFormValues({ savedEntry: data, input }));
      leaveGuardBypassRef.current = true;
      void navigate(`/admin/cms/${collection}/${data.id}?${new URLSearchParams({ returnTo })}`, { replace: true });
    },
  });

  const { execute: updateEntry, isExecuting: isUpdating } = useAction(updateCmsEntryAction, {
    onError: () => {
      setError(t.entryUpdateError());
      void message.error({ content: t.entryUpdateError(), key: ENTRY_SAVE_MESSAGE_KEY });
    },
    onExecute: () => {
      setError(null);
      void message.loading({ content: t.entryUpdating(), key: ENTRY_SAVE_MESSAGE_KEY, duration: 0 });
    },
    onSuccess: ({ data, input }) => {
      void message.success({ content: t.entryUpdated(), key: ENTRY_SAVE_MESSAGE_KEY });
      warnAfterCmsWrite(data);
      form.reset(getSavedFormValues({ savedEntry: data, input }));
      void revalidator.revalidate();

      if (entry?.id) {
        fetchVersionCount({ entryId: entry.id });
      }
    },
  });

  const [createdTags, setCreatedTags] = useState<TagOptionSource[]>([]);
  const { execute: loadTags, result: tagsResult, isExecuting: isLoadingTags } = useAction(listCmsTagsAction, {
    onError: () => {
      void message.error(t.tagsLoadError());
    },
  });
  const { execute: createTag, isExecuting: isCreatingTag } = useAction(createCmsTagAction, {
    onSuccess: ({ data }) => {
      if (data) {
        void message.success(t.namedTagCreated( { name: data.name }));
        warnAfterCmsWrite(data);
        // Keep a created option and its selection together until the list reloads.
        setCreatedTags((tags) => [...tags, { id: data.id, name: data.name, color: data.color }]);
        const currentTagIds = form.getValues("tagIds") || [];
        form.setValue("tagIds", [...currentTagIds, data.id], { shouldDirty: true });
        loadTags(); // Refresh tags list
        setSearchValue("");
        setIsTagSelectOpen(false);
      }
    },
    onError: () => {
      setError(t.tagCreateError());
      void message.error(t.tagCreateError());
    },
  });
  const { execute: generateSeoDescription, isExecuting: isGeneratingSeo } = useAction(generateSeoDescriptionAction, {
    onError: () => {
      setError(t.seoGenerateError());
      void message.error(t.seoGenerateError());
    },
    onSuccess: ({ data }) => {
      if (data?.description) {
        form.setValue("seoDescription", data.description, { shouldDirty: true });
        void message.success(t.seoGenerated());
      }
    },
  });

  const [isVersionHistoryOpen, setIsVersionHistoryOpen] = useState(false);
  const [versionCount, setVersionCount] = useState<number | null>(null);

  const {
    execute: fetchVersionCount,
    result: versionCountResult,
    isExecuting: isLoadingVersionCount,
  } = useAction(getCmsEntryVersionCountAction, {
    onError: () => {
      void message.error(t.versionCountError());
    },
  });

  useEffect(() => {
    if (mode === "edit" && entry?.id) {
      fetchVersionCount({ entryId: entry.id });
    }
  }, [entry?.id, fetchVersionCount, mode]);

  useEffect(() => {
    if (typeof versionCountResult.data === "number") {
      setVersionCount(versionCountResult.data);
    }
  }, [versionCountResult.data]);

  const isExecuting = isCreating || isUpdating;

  const [searchValue, setSearchValue] = useState("");
  const [isTagSelectOpen, setIsTagSelectOpen] = useState(false);

  useEffect(() => {
    loadTags();
  }, [loadTags]);

  // Until the list loads, the entry's own tags stand in, so its selected values have options.
  const availableTags = useMemo(() => {
    const listedTags: TagOptionSource[] = tagsResult.data ?? entry?.tags?.map(({ tag }) => tag) ?? [];
    const listedIds = new Set(listedTags.map((tag) => tag.id));

    return [...listedTags, ...createdTags.filter((tag) => !listedIds.has(tag.id))];
  }, [tagsResult.data, entry?.tags, createdTags]);

  const isDirty = form.formState.isDirty;

  const hasUnsavedChanges = useCallback(() => isDirty && !isExecuting && !leaveGuardBypassRef.current, [isDirty, isExecuting]);

  useWorkspaceLeaveGuard({
    enabled: hasUnsavedChanges,
  });

  const handleNavigateBack = useCallback(() => {
    void navigate(returnTo);
  }, [navigate, returnTo]);

  function reloadEditorContent() {
    resetFromServerRef.current = true;
    void revalidator.revalidate();
    if (entry) {
      fetchVersionCount({ entryId: entry.id });
    }
  }

  const handleTitleChange = (value: string) => {
    form.setValue("title", value, { shouldDirty: true });
    if (mode === "create" && !isSlugManuallyEditedRef.current) {
      const generatedSlug = generateSlug(value);
      form.setValue("slug", generatedSlug, { shouldDirty: true });
    }
  };

  const handleSlugChange = (value: string) => {
    form.setValue("slug", value, { shouldDirty: true });
    if (!isSlugManuallyEditedRef.current) {
      isSlugManuallyEditedRef.current = true;
    }
  };

  const handleGenerateSeoDescription = useCallback(() => {
    if (!entry?.id) {
      void message.error(t.saveBeforeSeo());
      return;
    }

    generateSeoDescription({
      id: entry.id,
    });
  }, [entry?.id, generateSeoDescription, message, t.format]);

  const tagOptions: CmsTagOption[] = useMemo(
    () =>
      availableTags.map((tag) => ({
        label: tag.name,
        value: tag.id,
        color: tag.color ?? undefined,
      })),
    [availableTags]
  );

  const handleCreateTag = useCallback(
    (tagName: string) => {
      if (!tagName.trim()) {
        return;
      }

      const slug = generateSlug(tagName);

      createTag({
        name: tagName.trim(),
        slug,
        description: "",
        color: undefined,
      });
    },
    [createTag]
  );

  const hasExactMatch = useMemo(
    () =>
      tagOptions.some(
        (option) => option.label.toLowerCase() === searchValue.toLowerCase()
      ),
    [tagOptions, searchValue]
  );

  const emptyIndicator = (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={searchValue ? t.noMatchingTag( { query: searchValue }) : t.noTagsFound()}>
      {searchValue.trim() && !hasExactMatch && (
        <Button className="cms-entry-form-action" classNames={{ icon: "cms-entry-form-action-icon" }} onMouseDown={(event) => event.preventDefault()} onClick={() => handleCreateTag(searchValue)} loading={isCreatingTag} disabled={isExecuting}>
          <span className="cms-entry-form-action-label">{t.createNamedTag( { name: searchValue })}</span>
        </Button>
      )}
    </Empty>
  );

  const currentSlug = form.watch("slug");
  const { navigationKey, previewUrl } = getCmsEntryPreview({
    collection,
    currentSlug,
    navigationPublicUrl,
  });
  const showNavigationAlert = mode === "edit" && Boolean(navigationKey) && !previewUrl;
  const navigationAlert = showNavigationAlert ? (
    <Alert type="info" showIcon message={t.noPublicUrl()} description={t.noPublicUrlHelp.rich( {
      navigation: (chunks) => <Link className="cms-entry-form-help-link" href={`/admin/cms/navigation/${navigationKey}`} target="_blank" rel="noopener noreferrer">{chunks}</Link>,
    })} />
  ) : null;

  const onSubmit = (data: CmsEntryFormData) => {
    // Serialize content to prevent Next.js from converting attrs to functions
    const serializedContent = JSON.parse(JSON.stringify(data.content));

    // Clean up custom fields before submitting
    const cleanedFields: Record<string, unknown> = {};

    // Process all fields defined in the schema
    for (const fieldConfig of customFields) {
      const value = data.fields?.[fieldConfig.name];

      if (fieldConfig.type === "number") {
        // Convert empty string or NaN to undefined, otherwise parse as number
        const strValue = String(value);
        if (strValue === "" || strValue === "NaN" || value === undefined) {
          // Only include if not optional, otherwise omit
          if (fieldConfig.required) {
            cleanedFields[fieldConfig.name] = undefined;
          }
        } else {
          const numValue = Number(value);
          cleanedFields[fieldConfig.name] = isNaN(numValue) ? undefined : numValue;
        }
      } else if (fieldConfig.type === "date") {
        // Convert empty string to undefined, otherwise ensure it's a Date object
        if (value === "" || value === null || value === undefined) {
          // Only include if not optional, otherwise omit
          if (fieldConfig.required) {
            cleanedFields[fieldConfig.name] = undefined;
          }
        } else {
          cleanedFields[fieldConfig.name] = value instanceof Date ? value : new Date(value as string);
        }
      } else {
        // For string/textarea, omit empty strings for optional fields
        if (value === "" || value === undefined) {
          // Only include if not optional, otherwise omit
          if (fieldConfig.required) {
            cleanedFields[fieldConfig.name] = undefined;
          }
        } else {
          cleanedFields[fieldConfig.name] = value;
        }
      }
    }

    if (mode === "create") {
      createEntry({
        ...data,
        collection: collection as CollectionsUnion,
        content: serializedContent,
        fields: cleanedFields,
        tagIds: data.tagIds || [],
      });
    } else {
      if (!entry) {
        return;
      }

      updateEntry({
        ...data,
        id: entry.id,
        content: serializedContent,
        fields: cleanedFields,
        tagIds: data.tagIds || [],
      });
    }
  };

  const fieldError = (value?: string) => translateValidationKey(validationT.format, value);
  const saveLabel = t.format(getCmsEntrySaveLabelKey(statusValue));

  return (
    <AdminPage variant="editor" title={pageTitle} description={pageSubtitle}
      extra={<Space wrap>
        <Button type="primary" htmlType="submit" form={ENTRY_FORM_ID} className="cms-entry-form-action" classNames={{ icon: "cms-entry-form-action-icon" }} loading={isExecuting} icon={<Save size={16} />}>
          <span className="cms-entry-form-action-label">{saveLabel}</span>
        </Button>
        {mode === "edit" && entry && <Button icon={<History size={16} />} onClick={() => setIsVersionHistoryOpen(true)} disabled={isExecuting}>
          {t.versionHistoryButton()} <Badge count={versionCount ?? 0} showZero overflowCount={999} />
          {isLoadingVersionCount && versionCount === null ? "…" : null}
        </Button>}
        <Button aria-label={t.cancel()} onClick={handleNavigateBack} disabled={isExecuting}>{t.cancel()}</Button>
      </Space>}
    >
      <FormProvider {...form}>
        <Form component={false} layout="vertical" disabled={isExecuting}>
          <form id={ENTRY_FORM_ID} method="post" onSubmit={form.handleSubmit(onSubmit)}>
            <CmsEditorLayout context={<>
              {context?.(() => { leaveGuardBypassRef.current = true; })}
              {entry && staleFields !== undefined && <CmsTranslationStaleBanner entryId={entry.id} staleFields={staleFields} onContentReplaced={reloadEditorContent} />}
              {error && <Alert type="error" showIcon message={error} />}
              {navigationAlert}
            </>} publishing={<>
              <Card title={t.publishing()}>
                <Controller control={form.control} name="status" render={({ field, fieldState }) => (
                  <Form.Item label={t.status()} htmlFor="entry-status" validateStatus={fieldState.error ? "error" : undefined} help={fieldError(fieldState.error?.message)}>
                    <Select<NonNullable<CmsEntryFormInput["status"]>> {...field} id="entry-status" aria-label={t.status()} onChange={(value) => {
                      field.onChange(value);
                      if (value !== CMS_ENTRY_STATUS.SCHEDULED) {
                        form.setValue("publishedAt", undefined, { shouldDirty: true });
                      }
                    }} options={CMS_ENTRY_STATUS_CONFIG.map((status) => ({ value: status.value, label: getCmsStatusLabel({ status: status.value, translate: t.format }) }))} />
                  </Form.Item>
                )} />
                {statusValue === CMS_ENTRY_STATUS.SCHEDULED && <Controller control={form.control} name="publishedAt" render={({ field, fieldState }) => (
                  <Form.Item label={t.publishDateRequired()} htmlFor="entry-publish-date" extra={t.publishDateHelp()} validateStatus={fieldState.error ? "error" : undefined} help={fieldError(fieldState.error?.message)}>
                    <Input aria-required id="entry-publish-date" ref={field.ref} onBlur={field.onBlur} type="datetime-local" value={formatDateTimeLocalValue(field.value)} min={formatDateTimeLocalValue(new Date(Date.now() + 60000))} onChange={(event) => field.onChange(event.target.value ? new Date(event.target.value) : undefined)} />
                  </Form.Item>
                )} />}
              </Card>
              <CmsEntryMetadata customFields={customFields} navigationKey={navigationKey} disabled={isExecuting} canGenerateSeo={Boolean(entry?.id)} isGeneratingSeo={isGeneratingSeo} onSlugChange={handleSlugChange} onGenerateSeo={handleGenerateSeoDescription} />
              <Card title={t.featuredImage()}>
                <Controller control={form.control} name="featuredImageId" render={({ field, fieldState }) => (
                  <Form.Item extra={t.featuredImageHelp()} validateStatus={fieldState.error ? "error" : undefined} help={fieldError(fieldState.error?.message)}>
                    <FeaturedImageUpload collection={collection} value={field.value} disabled={isExecuting} featuredImage={entry?.featuredImage} featuredImageUrl={entry?.featuredImageUrl} onChange={field.onChange} />
                  </Form.Item>
                )} />
              </Card>
              <Card title={t.tags()}>
                {tagsResult.serverError && <Alert type="error" showIcon message={t.tagsLoadError()} action={<Button size="small" onClick={() => loadTags()} loading={isLoadingTags} disabled={isExecuting}>{t.retry()}</Button>} />}
                <Controller control={form.control} name="tagIds" render={({ field, fieldState }) => (
                  <Form.Item label={t.selectTags()} htmlFor="entry-tags" validateStatus={fieldState.error ? "error" : undefined} help={fieldError(fieldState.error?.message)} extra={t.tagsSearchHelp.rich( { tags: (chunks) => <Link className="cms-entry-form-help-link" href="/admin/cms/tags" target="_blank" rel="noopener noreferrer">{chunks}</Link> })}>
                    <Select<string[], CmsTagOption> id="entry-tags" ref={field.ref} mode="multiple" value={field.value ?? []} onChange={field.onChange} onBlur={field.onBlur} options={tagOptions} optionRender={(option) => <Tag color={option.data.color}>{option.data.label}</Tag>} tagRender={({ label, value, closable, onClose }) => (
                      <Tag color={tagOptions.find((option) => option.value === value)?.color} closable={closable} onClose={onClose} onMouseDown={(event) => { event.preventDefault(); event.stopPropagation(); }}>{label}</Tag>
                    )} placeholder={t.selectTagsPlaceholder()} loading={isLoadingTags} disabled={isExecuting || isCreatingTag} showSearch optionFilterProp="label" open={isTagSelectOpen} onOpenChange={setIsTagSelectOpen} searchValue={searchValue} onSearch={setSearchValue} notFoundContent={emptyIndicator} style={{ width: "100%" }} />
                  </Form.Item>
                )} />
              </Card>
              {mode === "edit" && entry && <CmsEntryInformation entry={entry} previewUrl={previewUrl} />}
            </>}>
              <Card size="small">
                <Controller control={form.control} name="title" render={({ field, fieldState }) => (
                  <Form.Item className="cms-entry-form-title" label={t.titleRequiredLabel()} htmlFor="entry-title" validateStatus={fieldState.error ? "error" : undefined} help={fieldError(fieldState.error?.message)}>
                    <Input {...field} aria-required id="entry-title" placeholder={t.titlePlaceholder()} onChange={(event) => { field.onChange(event); handleTitleChange(event.target.value); }} />
                  </Form.Item>
                )} />
              </Card>
              <Card title={t.content()}>
                <Controller control={form.control} name="content" render={({ field, fieldState }) => (
                  <Form.Item validateStatus={fieldState.error ? "error" : undefined} help={fieldError(fieldState.error?.message)}>
                    <SimpleEditor content={field.value} onChange={field.onChange} collection={collection} editable={!isExecuting} />
                  </Form.Item>
                )} />
              </Card>
            </CmsEditorLayout>
          </form>
        </Form>
      </FormProvider>
      {mode === "edit" && entry && <VersionHistory entryId={entry.id} currentVersion={entry} isOpen={isVersionHistoryOpen} onOpenChange={setIsVersionHistoryOpen} onVersionCountChange={setVersionCount} onRestored={reloadEditorContent} />}
    </AdminPage>
  );
}

function CmsEntryInformation({ entry, previewUrl }: { entry: GetCmsCollectionResult; previewUrl: string | null }) {
  const t = useMessages(clientAdminCmsMessages);
  const locale = useLocale();

  return (
    <Card title={t.entryInformation()}>
      <Descriptions column={1} size="small" items={[
        { key: "created", label: t.createdLabel(), children: <span><ClientRelativeTime value={entry.createdAt} locale={locale} /><br /><Typography.Text type="secondary">{formatDateTime(entry.createdAt, locale)}</Typography.Text></span> },
        { key: "updated", label: t.updatedLabel(), children: <span><ClientRelativeTime value={entry.updatedAt} locale={locale} /><br /><Typography.Text type="secondary">{formatDateTime(entry.updatedAt, locale)}</Typography.Text></span> },
        ...(entry.publishedAt ? [{ key: "published", label: entry.status === CMS_ENTRY_STATUS.SCHEDULED ? t.scheduledLabel() : t.publishedLabel(), children: <span><ClientRelativeTime value={entry.publishedAt} locale={locale} /><br /><Typography.Text type="secondary">{formatDateTime(entry.publishedAt, locale)}</Typography.Text></span> }] : []),
        ...(previewUrl ? [{ key: "preview", label: t.previewLabel(), children: <Link href={previewUrl} target="_blank" rel="noopener noreferrer" style={{ overflowWrap: "anywhere" }}>{SITE_URL}{previewUrl}</Link> }] : []),
      ]} />
    </Card>
  );
}

interface CmsEntryFormProps {
  collection: string;
  navigationPublicUrl?: string | null;
  mode: "create" | "edit";
  entry?: GetCmsCollectionResult;
  pageTitle: string;
  pageSubtitle: string;
  returnTo: string;
  context?: (acceptLeave: () => void) => ReactNode;
  staleFields?: TranslatableEntryField[];
}

function getCmsEntrySaveLabelKey(status: CmsEntryFormInput["status"]): "publishEntry" | "saveSchedule" | "saveDraft" | "saveChanges" {
  switch (status) {
    case CMS_ENTRY_STATUS.PUBLISHED:
      return "publishEntry";
    case CMS_ENTRY_STATUS.SCHEDULED:
      return "saveSchedule";
    case CMS_ENTRY_STATUS.DRAFT:
      return "saveDraft";
    default:
      return "saveChanges";
  }
}

function getCmsEntryFormDefaultValues({
  defaultFieldValues,
  entry,
  mode,
}: {
  defaultFieldValues: Record<string, unknown>;
  entry?: GetCmsCollectionResult;
  mode: CmsEntryFormProps["mode"];
}): CmsEntryFormInput {
  return {
    title: entry?.title || "",
    slug: entry?.slug || "",
    content: toEditableTiptapDoc(entry?.content),
    seoDescription: entry?.seoDescription || "",
    status: entry?.status || (mode === "create" ? CMS_ENTRY_STATUS.DRAFT : undefined),
    publishedAt: entry?.publishedAt ? new Date(entry.publishedAt) : undefined,
    tagIds: entry?.tags?.map((tag) => tag.tag.id) || [],
    fields: defaultFieldValues,
    featuredImageId: entry?.featuredImageId || undefined,
  };
}

function getCmsEntryPreview({
  collection,
  currentSlug,
  navigationPublicUrl,
}: {
  collection: string;
  currentSlug: string;
  navigationPublicUrl: string | null;
}): { navigationKey: string | null; previewUrl: string | null } {
  const collectionSlug = collection as CollectionsUnion;
  const collectionConfig = cmsConfig.collections[collectionSlug];
  const navigationKey = getCmsCollectionNavigationKey(collectionSlug);
  const previewUrlBuilder = "previewUrl" in collectionConfig
    ? collectionConfig.previewUrl
    : undefined;
  const previewUrl = navigationKey
    ? navigationPublicUrl
    : currentSlug.trim() && previewUrlBuilder
      ? (previewUrlBuilder(currentSlug))
      : null;

  return { navigationKey, previewUrl };
}

// Every custom field gets a key, even an empty one. A mounted input reports `undefined` for an
// empty field, so a reset to an object without the key would leave the form dirty after a save.
function withCustomFieldKeys({
  fields,
  customFields,
}: {
  fields: Record<string, unknown> | null | undefined;
  customFields: FieldConfig[];
}): Record<string, unknown> {
  const values = { ...fields };

  for (const field of customFields) {
    if (!(field.name in values)) {
      values[field.name] = field.defaultValue;
    }
  }

  return values;
}

function formatDateTimeLocalValue(value: unknown): string {
  if (!value) {
    return "";
  }

  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function toFormDate(value: unknown): Date | undefined {
  if (!value) {
    return undefined;
  }

  const date = value instanceof Date ? value : new Date(String(value));

  return Number.isNaN(date.getTime()) ? undefined : date;
}

interface TagOptionSource {
  id: string;
  name: string;
  color: string | null;
}

interface CmsTagOption {
  label: string;
  value: string;
  color?: string;
}
