/** Purge known Markdown prefixes after the durable write; individual failures never undo it. */
export interface MarkdownPageCache {
  purge(input: { pathnames: string[] }): Promise<void>;
}
