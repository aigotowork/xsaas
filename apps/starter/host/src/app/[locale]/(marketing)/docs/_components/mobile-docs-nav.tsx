"use client";
import { clientCommonMessages, clientDocsNavigationMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useState } from "react";
import { MenuIcon as Menu } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@xsaas/ui/components/overlays/sheet.tsx";
import type { DocsNavigationNode } from "@xsaas/saas-server/modules/content/docs/index.ts";
import type { CmsIconBodyByKey } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { DocsRouteLinks } from "./docs-guide-links";
import { DocsSidebar } from "./docs-sidebar";

interface MobileDocsNavProps {
  nodes: DocsNavigationNode[];
  iconBodyByKey: CmsIconBodyByKey;
}

export function MobileDocsNav({ nodes, iconBodyByKey }: MobileDocsNavProps) {
  const t = useMessages(clientDocsNavigationMessages);
  const tCommon = useMessages(clientCommonMessages);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger
        render={<Button variant="outline" size="sm" className="h-11 gap-2 px-4" />}
      >
          <Menu className="size-4" />
          {t.browseDocs()}
      </SheetTrigger>

      <SheetContent closeLabel={tCommon.close()}
        side="left"
        className="w-70 bg-muted p-0 sm:max-w-70"
      >
        <SheetHeader className="border-b px-4 py-4 text-left">
          <SheetTitle>{t.heading()}</SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto py-4">
          {/* Guides first, then the static reference and machine surfaces. */}
          <DocsSidebar
            nodes={nodes}
            iconBodyByKey={iconBodyByKey}
            className="px-4"
            onNavigate={() => setIsOpen(false)}
          />
          <div className="mt-4 space-y-1 border-t px-4 pt-4">
            <DocsRouteLinks onNavigate={() => setIsOpen(false)} />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
