/** @aiPurpose Compose administration page regions with a shared native ProComponents layout. */
"use client";

import { PageContainer } from "@ant-design/pro-components";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AdminPageProps } from "./contracts";
import "@xsaas/saas-admin/features/_layouts/admin-page.styles.scss";

/** @aiPurpose Provide consistent page headings, breadcrumbs and spacing. @aiUsage Pass server-rendered business blocks as children and choose their spatial variant. */
export function AdminPage({ title, description, breadcrumbs, extra, variant = "list", children }: AdminPageProps) {
  return (
    <PageContainer
      className={`admin-page admin-page-${variant}`}
      title={<h1 className="admin-page-title">{title}</h1>}
      content={description}
      extra={extra}
      breadcrumb={breadcrumbs ? {
        items: breadcrumbs.map(({ title: label, href }) => ({
          title: href ? <Link href={href}>{label}</Link> : label,
        })),
      } : undefined}
      breadcrumbRender={breadcrumbs ? undefined : false}
    >
      {children}
    </PageContainer>
  );
}
