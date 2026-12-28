"use client";
import { clientMcpMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { AssistantIcon as Bot } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

import { ConnectAgentGuide } from "@xsaas/saas-client/features/shared/agent-connection/connect-agent-guide.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { MCP_DOCS_PATH } from "@xsaas/app/config/constants.ts";
// The docs guide lives under `app/[locale]`, so it needs the locale-prefixing Link.
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

// The settings-side entry point to the MCP server: same registry the docs render, minus a real
// secret — keys are only ever interpolated in the dialog that just created one.
/** @aiPurpose Offer configured native MCP connection instructions.
 * @aiUsage Render in account API/MCP settings with application messages and public configuration. */
export function McpConnectSection() {
  const t = useMessages(clientMcpMessages);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Bot className="h-4 w-4 text-muted-foreground" />
          {t.title()}
        </CardTitle>
        <CardDescription>{t.description()}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ConnectAgentGuide />
        <p className="text-xs text-muted-foreground">
          {t.docsCrossLink.rich( {
            link: (chunks) => (
              <Link href={MCP_DOCS_PATH} className="underline underline-offset-4">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </CardContent>
    </Card>
  );
}
