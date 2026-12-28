/** @aiPurpose Show a credential introspection example valid for every audience and scope set. */
"use client";
import { clientRestApiMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ExternalDestinationIcon as ExternalLink } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { CommandIcon as Terminal } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

import { CopyToClipboardButton } from "@xsaas/saas-client/components/copy-to-clipboard-button.tsx";
import { HighlightedCode } from "@xsaas/saas-client/features/shared/agent-connection/highlighted-code.tsx";
import { API_DOCS_PATH, API_OPENAPI_SPEC_PATH, API_V1_BASE_PATH, SITE_URL } from "@xsaas/app/config/constants.ts";
import { API_KEY_PLACEHOLDER } from "@xsaas/app/config/constants/agent-clients.ts";
// The reference lives under `app/[locale]`, so it needs the locale-prefixing Link.
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

// A key is a bearer token for the REST API as much as it is MCP credentials, so wherever we hand
// one out we show both. Credential introspection works with every audience and grant set.
const QUICKSTART_PATH = "/credential";

function buildCurlSnippet(apiKey: string): string {
  return `curl ${SITE_URL}${API_V1_BASE_PATH}${QUICKSTART_PATH} \\\n  -H "Authorization: Bearer ${apiKey}"`;
}

/** @aiPurpose Show a credential introspection example valid for every audience and scope set.
 * @aiUsage Pass a just-created secret only within the one-time delivery dialog; otherwise use the placeholder.
 */
export function RestApiQuickstart({ apiKey }: { apiKey?: string }) {
  const t = useMessages(clientRestApiMessages);
  const snippet = buildCurlSnippet(apiKey ?? API_KEY_PLACEHOLDER);
  const baseUrl = `${SITE_URL}${API_V1_BASE_PATH}`;

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Terminal className="h-4 w-4 text-muted-foreground" />
          {t.title()}
        </p>
        <p className="text-xs text-muted-foreground">{t.description()}</p>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t.baseUrlLabel()}
        </p>
        <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-2">
          <code className="min-w-0 flex-1 break-all font-mono text-xs">{baseUrl}</code>
          <CopyToClipboardButton value={baseUrl} label={t.copySnippet()} />
        </div>
      </div>

      <div className="space-y-2 rounded-md border p-3">
        <p className="text-xs text-muted-foreground">
          {apiKey
            ? t.snippetHint()
            : t.placeholderNote({ placeholder: API_KEY_PLACEHOLDER })}
        </p>
        <div className="flex items-start gap-2 rounded-md bg-muted/50 p-2">
          <pre role="region" tabIndex={0} aria-label={t.title()} className="min-w-0 flex-1 overflow-x-auto text-xs">
            <HighlightedCode code={snippet} language="bash" className="font-mono" />
          </pre>
          <CopyToClipboardButton value={snippet} label={t.copySnippet()} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <Link
          href={API_DOCS_PATH}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1 underline underline-offset-4"
        >
          {t.referenceLink()}
          <ExternalLink className="h-3 w-3" />
        </Link>
        <a
          href={API_OPENAPI_SPEC_PATH}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1 text-muted-foreground underline underline-offset-4"
        >
          {t.specLink()}
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
