export interface MessageScope {
  entryPaths: readonly string[];
  boundaryPaths?: readonly string[];
  namespaces: readonly string[];
}
export function sourceFiles(directory: string): string[];
export function clientUsage(options: {
  entries: readonly string[];
  root?: string;
  followImports?: boolean;
  /** Absolute paths owned by other providers; ancestor directories containing explicit entries do not cut their seed region. */
  boundaryPaths?: readonly string[];
}): { files: Set<string>; namespaces: string[] };
export function scopeEntries(options: { scope: MessageScope; scopes: Record<string, MessageScope>; root?: string }): string[];
