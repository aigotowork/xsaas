/** Types and selected-application provider supply for browser and host composition. */
import type { TranslatorNamespace } from "./translator.ts";
import { CLIENT_MESSAGE_SCOPES } from "@xsaas/app/config/i18n/client-scopes.ts";

export { CLIENT_MESSAGE_SCOPES };
type StripClientPrefix<Namespace> = Namespace extends `Client.${infer Path}` ? Path : never;
export type ClientNamespace = StripClientPrefix<Extract<TranslatorNamespace, `Client.${string}`>>;

export interface ClientMessageScope {
  /** Source files/directories relative to the selected application's root. */
  entryPaths: readonly string[];
  /** Nested source boundaries with independent message supply, relative to the app root. */
  boundaryPaths?: readonly string[];
  /** Client-relative namespace paths; a parent path supplies its descendants. */
  namespaces: readonly ClientNamespace[];
}

// Standalone and host-mounted roots consume the same app-owned provider declarations.
export const ADMIN_MESSAGE_NAMESPACES: readonly ClientNamespace[] = CLIENT_MESSAGE_SCOPES.admin.namespaces;
export const PRODUCT_MESSAGE_NAMESPACES: readonly ClientNamespace[] = CLIENT_MESSAGE_SCOPES.product.namespaces;
