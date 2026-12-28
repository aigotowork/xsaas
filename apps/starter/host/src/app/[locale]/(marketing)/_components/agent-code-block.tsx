/** @aiPurpose Share server-rendered connection and installation snippets with a small copy affordance. */
import "server-only";

import { CopyToClipboardButton } from "@xsaas/saas-client/components/copy-to-clipboard-button.tsx";

/** @aiPurpose Display copyable public code. @aiUsage Pass translated labels and public snippets, never credentials. */
export function AgentCodeBlock({ value, label, copyLabel }: AgentCodeBlockProps) {
  return (
    <figure className="min-w-0 rounded-lg border bg-muted/30 p-4">
      <figcaption className="mb-3 flex items-center justify-between gap-3 text-sm font-medium">
        {label}
        <CopyToClipboardButton value={value} label={copyLabel} />
      </figcaption>
      <pre className="overflow-x-auto text-xs leading-relaxed">
        <code>{value}</code>
      </pre>
    </figure>
  );
}

interface AgentCodeBlockProps {
  value: string;
  label: string;
  copyLabel: string;
}
