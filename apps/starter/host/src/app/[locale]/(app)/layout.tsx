/** @aiPurpose Preserve the framework route grouping. @aiUsage Product/Admin apps own their messages; native OAuth consent supplies its own host scope. */
export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
