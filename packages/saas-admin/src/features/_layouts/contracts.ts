/** @aiPurpose Define the shared presentation contract for administration page composition. */
import type { ReactNode } from "react";

/** @aiPurpose Describe an administration breadcrumb. @aiUsage Supply localized titles and locale-neutral internal paths. */
interface AdminBreadcrumbItem {
  title: ReactNode;
  href?: string;
}

/** @aiPurpose Define administration page regions and spatial intent. @aiUsage Compose server-provided business content through the shared AdminPage component. */
export interface AdminPageProps {
  title: ReactNode;
  description?: ReactNode;
  breadcrumbs?: AdminBreadcrumbItem[];
  extra?: ReactNode;
  variant?: "list" | "detail" | "editor" | "workbench";
  children: ReactNode;
}
