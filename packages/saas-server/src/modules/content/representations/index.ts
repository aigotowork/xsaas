/** @aiPurpose Expose Markdown request dispatch and page discovery capabilities used by application consumers. */
export { handleMarkdownRequest, MARKDOWN_DOWNLOAD_PARAM } from "./request";
export { resolveMdRequestTarget } from "./resolve-target";
export { markdownAlternateFor, readMarkdownAlternate, MARKDOWN_CONTENT_TYPE } from "./markdown-alternate";
export { markdownNegotiationRedirect } from "./accept-negotiation";
export { buildMarkdownPagePath, buildAbsoluteMarkdownPageUrl, localizedPagePathname } from "./page-paths";
export { buildMarkdownDocument, singleLine } from "./markdown-document";
export { markdownDownloadDisposition } from "./download-filename";
export { LLMS_DESCRIBED_BY_LINK, withHtmlDiscoveryLinkHeader, withLlmsDescribedByLinkHeader } from "./discovery-links";
