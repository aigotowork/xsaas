import type { ClientNamespace } from "./client-namespaces.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { loadMessageNamespaces, type MessageTree } from "./message-catalogs.ts";

// Copy `namespaces` (dotted paths) out of `source`, keeping the catalog's nesting.
function pickNamespaces({
  namespaces,
  source,
}: {
  namespaces: readonly string[];
  source: MessageTree;
}): MessageTree {
  const picked: MessageTree = {};

  for (const namespace of namespaces) {
    const segments = namespace.split(".");
    let from = source;
    let into = picked;

    for (const segment of segments.slice(0, -1)) {
      from = from[segment] as MessageTree;
      into = (into[segment] ??= {}) as MessageTree;
    }

    const leaf = segments[segments.length - 1];
    into[leaf] = from[leaf];
  }

  return picked;
}

// Every `AppIntlProvider` serializes what it receives into the RSC payload, so a provider
// takes only the namespaces its own subtree reads — see `CLIENT_MESSAGE_SCOPES`. Server-only copy
// stays out of selected provider payloads because the `client-translations-under-client-namespace` oxlint rule
// keeps every client string under `Client.*`.
//
// `locale` is required on purpose: resolving it here would read request headers and mark the
// render dynamic. Callers pass the locale they took from the URL segment or the user's cookie.
export async function getClientMessages({
  locale,
  namespaces,
}: {
  locale: Locale;
  namespaces: readonly ClientNamespace[];
}): Promise<{ Client: MessageTree }> {
  if (namespaces.length === 0) {
    return { Client: {} };
  }
  const messages = await loadMessageNamespaces({
    locale,
    namespaces: namespaces.map((namespace) => `Client.${namespace}`),
  });

  return {
    // The pick keeps the catalog's shape for the subtrees it copies, which the index-signature
    // walk above cannot express.
    Client: pickNamespaces({ namespaces, source: messages.Client as MessageTree }),
  };
}
