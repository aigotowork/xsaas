/** @aiPurpose Keep bounded directory filters in URL state using existing console forms. */
"use client";
import { clientAdminSeoMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Col, Form, Input, Row, Select, Space } from "antd";
import { useId, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { ADMIN_TABLE_PAGE_SIZE_OPTIONS, DEFAULT_ADMIN_TABLE_PAGE_SIZE, SEARCH_QUERY_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { LOCALES, LOCALE_LABELS } from "@xsaas/app/config/i18n/config.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { SEO_ISSUE_CODES, SEO_REASON_CODES } from "@xsaas/saas-server/modules/seo/policy/index.ts";
import { adminSeoQuerySchema, type AdminSeoQuery } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";

/** @aiPurpose Submit all filters together and reset the display window. @aiUsage Directory interaction island; choices come from its full authorized basis. */
export function SeoDirectoryFilters({ query, sources, collections, onApply, onReset }: {
  query: AdminSeoQuery; sources: readonly string[]; collections: readonly string[];
  onApply: (values: Partial<AdminSeoQuery>) => void; onReset: () => void;
}) {
  const t = useMessages(clientAdminSeoMessages);
  const tValidation = useMessages(clientValidationMessages);
  const advancedCount = [query.collection, query.publication, query.indexable, query.includeInSitemap, query.reasonCode, query.diagnosticCode].filter(Boolean).length
    + Number(query.pageSize !== DEFAULT_ADMIN_TABLE_PAGE_SIZE);
  const [expanded, setExpanded] = useState(advancedCount > 0);
  const advancedId = useId();
  const form = useForm<z.input<typeof adminSeoQuerySchema>, unknown, AdminSeoQuery>({
    resolver: zodResolver(adminSeoQuerySchema), defaultValues: { ...query, page: 1 },
  });
  const textOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));
  return <form method="post" noValidate onSubmit={form.handleSubmit(({ q, locale, sourceId, collection, publication, indexable, includeInSitemap, reasonCode, diagnosticCode, pageSize }) => {
    onApply({ q, locale, sourceId, collection, publication, indexable, includeInSitemap, reasonCode, diagnosticCode, pageSize });
  })}>
    <Form component={false} layout="vertical">
      <Row gutter={16}>
        <Col xs={24} md={12} lg={8}><Controller control={form.control} name="q" render={({ field, fieldState }) => <Form.Item label={t.search()} htmlFor="seo-filter-q" validateStatus={fieldState.invalid ? "error" : undefined} help={translateValidationKey(tValidation.format, fieldState.error?.message)}><Input {...field} id="seo-filter-q" value={field.value ?? ""} allowClear maxLength={SEARCH_QUERY_MAX_LENGTH} aria-invalid={fieldState.invalid} /></Form.Item>} /></Col>
        <Col xs={24} sm={12} lg={8}><Controller control={form.control} name="locale" render={({ field }) => <Form.Item label={t.contentLocale()} htmlFor="seo-filter-locale"><Select {...field} id="seo-filter-locale" allowClear options={LOCALES.map((value) => ({ value, label: LOCALE_LABELS[value] }))} /></Form.Item>} /></Col>
        <Col xs={24} sm={12} lg={8}><Controller control={form.control} name="sourceId" render={({ field }) => <Form.Item label={t.source()} htmlFor="seo-filter-source"><Select {...field} id="seo-filter-source" allowClear options={textOptions(sources)} /></Form.Item>} /></Col>
      </Row>
      <div id={advancedId} hidden={!expanded}>
      <Row gutter={16}>
        <Col xs={24} sm={12} lg={8}><Controller control={form.control} name="collection" render={({ field }) => <Form.Item label={t.collection()} htmlFor="seo-filter-collection"><Select {...field} id="seo-filter-collection" allowClear options={textOptions(collections)} /></Form.Item>} /></Col>
        <Col xs={24} sm={12} lg={8}><Controller control={form.control} name="publication" render={({ field }) => <Form.Item label={t.publication()} htmlFor="seo-filter-publication"><Select {...field} id="seo-filter-publication" allowClear options={(["published", "draft", "scheduled", "archived"] as const).map((value) => ({ value, label: t.format(`publicationState.${value}`) }))} /></Form.Item>} /></Col>
        <Col xs={24} sm={12} lg={8}><Controller control={form.control} name="indexable" render={({ field }) => <Form.Item label={t.indexable()} htmlFor="seo-filter-indexable"><Select {...field} id="seo-filter-indexable" allowClear options={[{ value: "true", label: t.allowed() }, { value: "false", label: t.excluded() }]} /></Form.Item>} /></Col>
        <Col xs={24} sm={12} lg={8}><Controller control={form.control} name="includeInSitemap" render={({ field }) => <Form.Item label={t.inSitemap()} htmlFor="seo-filter-sitemap"><Select {...field} id="seo-filter-sitemap" allowClear options={[{ value: "true", label: t.included() }, { value: "false", label: t.excluded() }]} /></Form.Item>} /></Col>
        <Col xs={24} sm={12} lg={8}><Controller control={form.control} name="reasonCode" render={({ field }) => <Form.Item label={t.reason()} htmlFor="seo-filter-reason"><Select {...field} id="seo-filter-reason" allowClear showSearch options={SEO_REASON_CODES.map((value) => ({ value, label: t.format(`Reasons.${value}`) }))} /></Form.Item>} /></Col>
        <Col xs={24} sm={12} lg={8}><Controller control={form.control} name="diagnosticCode" render={({ field }) => <Form.Item label={t.issue()} htmlFor="seo-filter-issue"><Select {...field} id="seo-filter-issue" allowClear options={textOptions(SEO_ISSUE_CODES)} /></Form.Item>} /></Col>
        <Col xs={24} sm={12} lg={8}><Controller control={form.control} name="pageSize" render={({ field }) => <Form.Item label={t.pageSize()} htmlFor="seo-filter-page-size"><Select {...field} id="seo-filter-page-size" options={ADMIN_TABLE_PAGE_SIZE_OPTIONS.map((value) => ({ value, label: String(value) }))} /></Form.Item>} /></Col>
      </Row>
      </div>
      <Space wrap>
        <Button type="primary" htmlType="submit">{t.apply()}</Button><Button onClick={onReset}>{t.reset()}</Button>
        <Button htmlType="button" type="link" aria-expanded={expanded} aria-controls={advancedId} onClick={() => setExpanded(!expanded)}>{t.moreFilters({ count: advancedCount })}</Button>
      </Space>
    </Form>
  </form>;
}
