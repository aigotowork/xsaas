import { cn } from "@xsaas/ui/lib/utils.ts"

/** @aiusage Represent a loading surface without asserting that loading succeeded. */
function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  )
}

export { Skeleton }

