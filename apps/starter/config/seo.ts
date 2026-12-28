// Each deployment explicitly opts into indexing, including production builds used for previews.
declare const __SEO_INDEXING_ENABLED__: boolean;

export const SEO_INDEXING_ENABLED =
  typeof __SEO_INDEXING_ENABLED__ === "undefined" ? false : __SEO_INDEXING_ENABLED__;
