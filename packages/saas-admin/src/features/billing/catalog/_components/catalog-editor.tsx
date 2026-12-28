/** @aiPurpose Prepare immutable catalog drafts with existing safe actions and Ant Design form presentation. */
"use client";
import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Alert, Button, Card, Input, Select, Space } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { CatalogDocument } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { CATALOG_COLLECTIONS } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";
import { catalogDetailHref } from "@xsaas/saas-server/modules/administration/billing/console/catalog-navigation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { BILLING_DRAFT_MAX_LENGTH, billingDraftSchema, billingDraftStartSchema } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { startBillingDraftAction, cloneBillingDraftAction, exportBillingDraftAction } from "@xsaas/app/generated/browser/admin-billing.ts";

const DRAFT_STORAGE_KEY = "billing-admin-catalog-draft";
const DRAFT_KINDS = billingDraftStartSchema.shape.kind.options;

/** @aiPurpose Clone/create, validate and download new catalog rules. @aiUsage Authorized editor route supplies released rules and optional selected identity. */
export function CatalogEditor({
  document,
  initialSelection = "",
}: {
  document: CatalogDocument;
  initialSelection?: string;
}) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  const [selected, setSelected] = useState(initialSelection);
  const [download, setDownload] = useState<CatalogDraftDownload | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [failure, setFailure] = useState("");
  const form = useForm<z.output<typeof billingDraftSchema>>({
    resolver: zodResolver(billingDraftSchema),
    defaultValues: { json: "" },
  });
  const metadata = useForm<z.output<typeof billingDraftStartSchema>>({
    resolver: zodResolver(billingDraftStartSchema),
    defaultValues: { kind: "feature", id: "", name: "" },
  });
  useEffect(() => {
    const json = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (json && json.length <= BILLING_DRAFT_MAX_LENGTH) {
      form.setValue("json", json);
    }
  }, [form]);
  const revisions = catalogRevisions(document);
  function acceptDraft(json: string) {
    form.setValue("json", json);
    sessionStorage.setItem(DRAFT_STORAGE_KEY, json);
    setDownload(null);
    setIssues([]);
    setFailure("");
  }
  const start = useAction(startBillingDraftAction, {
    onSuccess: ({ data }) => {
      if (data) {
        acceptDraft(data);
      }
    },
    onError: ({ error }) =>
      setFailure(error.serverError?.message || t.failure()),
  });
  const clone = useAction(cloneBillingDraftAction, {
    onSuccess: ({ data }) => {
      if (data) {
        acceptDraft(data);
      }
    },
    onError: ({ error }) =>
      setFailure(error.serverError?.message || t.failure()),
  });
  const exporter = useAction(exportBillingDraftAction, {
    onSuccess: ({ data }) => {
      if (data?.success) {
        setDownload({
          content: data.content,
          filename: data.filename,
          files: data.files,
        });
        setIssues([]);
        setFailure("");
      } else if (data) {
        setIssues(data.issues);
      }
    },
    onError: ({ error }) =>
      setFailure(error.serverError?.message || t.failure()),
  });
  const pending =
    start.isExecuting || clone.isExecuting || exporter.isExecuting;
  function downloadJson(file?: { path: string; json: string }) {
    if (!download) {
      return;
    }
    const url = URL.createObjectURL(
      new Blob([file?.json ?? download.content], { type: "application/json" }),
    );
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = file ? file.path.replaceAll("/", "-") : download.filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <Alert showIcon type="info" message={t.draftHelp()} />
      {failure && <Alert showIcon type="error" message={failure} />}
      <div className="grid min-w-0 gap-6 xl:grid-cols-2">
        <ReleasedCatalogRules revisions={revisions} selected={selected} onSelect={setSelected} pending={pending} onClone={(revision) => clone.execute({
          collection: revision.collection,
          ref: { id: revision.definition.id, revision: revision.definition.revision },
        })} />
        <Card title={t.draft()}>
          <Space direction="vertical" size="middle" className="w-full">
            <form
              method="post"
              className="flex flex-col gap-3"
              onSubmit={metadata.handleSubmit((input) => start.execute(input))}
            >
              <label htmlFor="draft-kind">{t.kind()}</label>
              <Controller
                control={metadata.control}
                name="kind"
                render={({ field }) => (
                  <Select
                    {...field}
                    id="draft-kind"
                    disabled={pending}
                    options={DRAFT_KINDS.map((kind) => ({
                      value: kind,
                      label: t.format(kind),
                    }))}
                  />
                )}
              />
              <label htmlFor="draft-id">{t.id()}</label>
              <Controller
                control={metadata.control}
                name="id"
                render={({ field }) => (
                  <Input
                    {...field}
                    id="draft-id"
                    maxLength={128}
                    disabled={pending}
                    aria-invalid={Boolean(metadata.formState.errors.id)}
                  />
                )}
              />
              <label htmlFor="draft-name">{t.name()}</label>
              <Controller
                control={metadata.control}
                name="name"
                render={({ field }) => (
                  <Input
                    {...field}
                    id="draft-name"
                    maxLength={200}
                    disabled={pending}
                    aria-invalid={Boolean(metadata.formState.errors.name)}
                  />
                )}
              />
              {Object.keys(metadata.formState.errors).length > 0 && (
                <Alert type="error" showIcon message={t.invalidMetadata()} />
              )}
              <Button htmlType="submit" disabled={pending}>
                {t.createDraft()}
              </Button>
            </form>
            <form
              method="post"
              className="flex flex-col gap-3"
              onSubmit={form.handleSubmit((input) => {
                setDownload(null);
                exporter.execute(input);
              })}
            >
              <label htmlFor="draft-json">{t.json()}</label>
              <Controller
                control={form.control}
                name="json"
                render={({ field }) => (
                  <Input.TextArea
                    {...field}
                    id="draft-json"
                    disabled={pending}
                    rows={16}
                    maxLength={BILLING_DRAFT_MAX_LENGTH}
                    onChange={(event) => {
                      field.onChange(event);
                      sessionStorage.setItem(
                        DRAFT_STORAGE_KEY,
                        event.target.value,
                      );
                      setDownload(null);
                      setIssues([]);
                      setFailure("");
                      exporter.reset();
                    }}
                  />
                )}
              />
              <Button
                type="primary"
                htmlType="submit"
                loading={exporter.isExecuting}
                disabled={pending}
              >
                {t.validateExport()}
              </Button>
            </form>
            <CatalogDraftExport issues={issues} download={download} onDownload={downloadJson} />
          </Space>
        </Card>
      </div>
    </>
  );
}

function ReleasedCatalogRules({ revisions, selected, onSelect, pending, onClone }: {
  revisions: ReturnType<typeof catalogRevisions>; selected: string; onSelect: (key: string) => void; pending: boolean;
  onClone: (revision: ReturnType<typeof catalogRevisions>[number]) => void;
}) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  const revision = revisions.find((entry) => entry.key === selected);
  return (
    <Card title={t.released()}>
      <Space direction="vertical" size="middle" className="w-full">
        <label htmlFor="catalog-source">{t.definition()}</label>
        <Select
          id="catalog-source"
          className="w-full"
          showSearch
          optionFilterProp="label"
          value={selected || undefined}
          onChange={onSelect}
          options={revisions.map((entry) => ({
            value: entry.key,
            label: `${entry.definition.name} · ${entry.key}`,
          }))}
        />
        {revision && (
          <>
            <Link
              href={catalogDetailHref({
                identity: {
                  collection: revision.collection,
                  id: revision.definition.id,
                  revision: revision.definition.revision,
                },
                returnTo: "/admin/billing/catalog/editor",
              })}
            >
              {t.viewRules()}
            </Link>
            <pre className="max-h-96 overflow-auto text-xs" tabIndex={0}>
              {JSON.stringify(revision.definition, null, 2)}
            </pre>
            <Button
              disabled={pending}
              onClick={() =>
                onClone(revision)
              }
            >
              {t.clone()}
            </Button>
          </>
        )}
      </Space>
    </Card>
  );
}

function CatalogDraftExport({ issues, download, onDownload }: {
  issues: string[]; download: CatalogDraftDownload | null; onDownload: (file?: { path: string; json: string }) => void;
}) {
  const t = useMessages(clientAdminBillingCatalogConsoleMessages);
  return <>
    {issues.length > 0 && (
      <Alert
        type="error"
        showIcon
        message={t.invalidDraft()}
        description={
          <ul>
            {issues.map((issue, index) => (
              <li key={index}>{issue}</li>
            ))}
          </ul>
        }
      />
    )}
    {download && (
      <Space direction="vertical" className="w-full">
        <Alert
          type="success"
          showIcon
          message={t.valid()}
          description={t.exportHelp()}
        />
        <Button onClick={() => onDownload()}>{t.download()}</Button>
        {download.files.map((file) => (
          <Space key={file.path} wrap>
            <code>{file.path}</code>
            <Button size="small" onClick={() => onDownload(file)}>
              {t.download()}
            </Button>
          </Space>
        ))}
      </Space>
    )}
  </>;
}

function catalogRevisions(document: CatalogDocument) {
  return CATALOG_COLLECTIONS.flatMap((collection) =>
    document[collection].map((definition) => ({
      collection,
      definition,
      key: `${collection}/${definition.id}@${definition.revision}`,
    })),
  );
}

interface CatalogDraftDownload {
  content: string;
  filename: string;
  files: Array<{ path: string; json: string }>;
}
