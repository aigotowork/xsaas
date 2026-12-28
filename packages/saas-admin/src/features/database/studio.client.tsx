/** @aiPurpose Load the packaged SQLite workbench only on the administrator database page. */
"use client";
import { clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { lazyComponent } from "@xsaas/saas-admin/runtime/lazy-component.tsx";
import { useMemo } from "react";
import { Skeleton } from "antd";
import { createStudioBFFClient } from "@prisma/studio-core/data/bff";
import { createSQLiteAdapter } from "@prisma/studio-core/data/sqlite-core";
import "@prisma/studio-core/ui/index.css";

import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import "./studio.tokens.css";

const Studio = lazyComponent({ load: () => import("@prisma/studio-core/ui").then((module) => module.Studio), fallback: <Skeleton active paragraph={{ rows: 10 }} /> });

/** @aiPurpose Load the packaged SQLite workbench only on the administrator database page. @aiUsage Mount inside the admin shell; database execution stays on the authenticated same-origin route. */
export function DatabaseStudio() {
  const locale = useLocale();
  const t = useMessages(clientAdminDatabaseMessages);
  const adapter = useMemo(() => {
    const { execute, executeTransaction } = createStudioBFFClient({
      url: localizedPathname({ pathname: "/admin/database/query", locale }),
    });
    // Omit the optional lint transport so the SQLite adapter uses its EXPLAIN fallback.
    return createSQLiteAdapter({ executor: { execute, executeTransaction } });
  }, [locale]);

  return (
    <section aria-label={t.title()} className="database-studio min-h-96 min-w-0 overflow-hidden rounded-lg border [&_.ps]:text-foreground">
      <Studio adapter={adapter} />
    </section>
  );
}
