/** Resolve the source declaration carried by the UI asset inventory. */
export function editorSourcePath(origin: string): string {
  return origin.replace(/^@xsaas\/ui\//, "packages/ui/src/");
}
