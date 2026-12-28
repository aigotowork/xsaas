/** The compiler's implicit runtime and the author's explicitly selected imports have separate origins. */
export function contentModuleImports({ allowedImports }: { allowedImports: readonly string[] }) {
  const jsxImportSource = "react";
  const runtimeImports = Object.freeze([`${jsxImportSource}/jsx-runtime`]);
  return Object.freeze({ jsxImportSource, runtimeImports, authorImports: Object.freeze([...allowedImports]) });
}
