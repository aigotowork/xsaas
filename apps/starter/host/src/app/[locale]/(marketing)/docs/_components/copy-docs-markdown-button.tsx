"use client";
import { clientCommonMessages, clientDocsMarkdownButtonMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useState } from "react";
import { toast } from "sonner";
import { AssistantIcon as Bot } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { ConfirmIcon as Check, CopyIcon as Copy, DownloadIcon as Download } from "@xsaas/ui/assets/families/icons/actions.ts";
import { ExternalDestinationIcon as ExternalLink, MoreActionsIcon as MoreHorizontal } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { ButtonGroup } from "@xsaas/ui/components/actions/button-group.tsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@xsaas/ui/components/overlays/dropdown-menu.tsx";
import { LLMS_TXT_PATH } from "@xsaas/app/config/constants.ts";

interface CopyDocsMarkdownButtonProps {
  markdown: string;
  rawMarkdownUrl: string;
  downloadUrl: string;
}

export function CopyDocsMarkdownButton({
  markdown,
  rawMarkdownUrl,
  downloadUrl,
}: CopyDocsMarkdownButtonProps) {
  const t = useMessages(clientDocsMarkdownButtonMessages);
  const tCommon = useMessages(clientCommonMessages);
  const [copied, setCopied] = useState(false);

  return (
    <ButtonGroup>
      <Button
        type="button"
        variant="outline"
        className="cursor-pointer"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(markdown);
          } catch {
            toast.error(tCommon.copyFailed());
            return;
          }
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
        {copied ? tCommon.copied() : t.copyMarkdown()}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t.moreOptions()}
            />
          }
        >
            <MoreHorizontal className="h-4 w-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuGroup>
            <DropdownMenuItem
              render={<a target="_blank" rel="noreferrer" href={rawMarkdownUrl} />}
            >
                <ExternalLink className="h-4 w-4" />
                {t.openAsMarkdown()}
            </DropdownMenuItem>
            <DropdownMenuItem
              render={<a target="_blank" rel="noreferrer" href={LLMS_TXT_PATH} />}
            >
                <Bot className="h-4 w-4" />
                {/* "llms.txt" is a filename/protocol constant, intentionally not localized */}
                {t.llmsTxt()}
            </DropdownMenuItem>
            <DropdownMenuItem render={<a href={downloadUrl} />}>
                <Download className="h-4 w-4" />
                {t.download()}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  );
}
