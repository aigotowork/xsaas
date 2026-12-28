/** @aiPurpose Resolve safe administration links from explicit resource identities, without runtime lookup. */
export { resolveExternalResources, selectExternalResources } from "./resolve";
export { buildStripeObjectLink } from "./stripe";
export type {
  CloudflareQueueIdentity,
  CloudflareResourceMetadata,
  ExternalResource,
  ExternalResourceInput,
  ResolveExternalResourcesInput,
  ResourceAction,
  ResourceArea,
  ResourceCategory,
  ResourceKind,
  ResourceProvider,
  SelectExternalResourcesInput,
  StripeObjectKind,
  StripeObjectLinkInput,
} from "./contracts";
