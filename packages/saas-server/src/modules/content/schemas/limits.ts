/** @aiPurpose Keep file-content budgets in one build-time contract. */
export const FILE_CONTENT_LIMITS = {
  sourceBytes: 1024 * 1024,
  frontmatterBytes: 16 * 1024,
  variantsPerCollection: 10_000,
  manifestBytes: 5 * 1024 * 1024,
  searchBytesPerLocale: 10 * 1024 * 1024,
  headings: 200,
  pathSegments: 8,
  pathLength: 2048,
  idLength: 128,
  aliases: 20,
  authorsPerEntry: 8,
  authors: 1000,
  tags: 5000,
  imageDimension: 16_384,
} as const;
