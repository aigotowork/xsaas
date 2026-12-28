import * as React from "react"

import { cn } from "@xsaas/ui/lib/utils.ts"

/**
 * @aiPurpose Present semantic tabular content inside a bounded overflow container.
 * @aiUsage Select containerOverflow="visible" when a named, keyboard-accessible ancestor owns scrolling; otherwise retain auto.
 * @aiBehavior Native attributes, className and ref target the table; containerOverflow affects only its wrapper.
 */
const Table = React.forwardRef<
  HTMLTableElement,
  TableProps
>(({ className, containerOverflow = "auto", ...props }, ref) => {
  const containerClassName = cn("relative w-full", containerOverflow === "visible" ? "overflow-visible" : "overflow-auto")

  return (
    <div className={containerClassName}>
      <table
        ref={ref}
        className={cn("w-full caption-bottom text-sm", className)}
        {...props}
      />
    </div>
  )
})
Table.displayName = "Table"

/** @aiusage Compose semantic Table sections and cells; callers own rows, sorting, pagination and overflow. */
const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn("[&_tr]:border-b", className)} {...props} />
))
TableHeader.displayName = "TableHeader"

/** @aiusage Compose semantic Table sections and cells; callers own rows, sorting, pagination and overflow. */
const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    className={cn("[&_tr:last-child]:border-0", className)}
    {...props}
  />
))
TableBody.displayName = "TableBody"

/** @aiusage Compose semantic Table sections and cells; callers own rows, sorting, pagination and overflow. */
const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn(
      "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
      className
    )}
    {...props}
  />
))
TableFooter.displayName = "TableFooter"

/** @aiusage Compose semantic Table sections and cells; callers own rows, sorting, pagination and overflow. */
const TableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement>
>(({ className, ...props }, ref) => (
  <tr
    ref={ref}
    className={cn(
      "border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted",
      className
    )}
    {...props}
  />
))
TableRow.displayName = "TableRow"

/** @aiusage Compose semantic Table sections and cells; callers own rows, sorting, pagination and overflow. */
const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn(
      "h-12 px-4 text-left align-middle font-medium text-muted-foreground [&:has([role=checkbox])]:pr-0",
      className
    )}
    {...props}
  />
))
TableHead.displayName = "TableHead"

/** @aiusage Compose semantic Table sections and cells; callers own rows, sorting, pagination and overflow. */
const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn("p-4 align-middle [&:has([role=checkbox])]:pr-0", className)}
    {...props}
  />
))
TableCell.displayName = "TableCell"

/** @aiusage Compose semantic Table sections and cells; callers own rows, sorting, pagination and overflow. */
const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption
    ref={ref}
    className={cn("mt-4 text-sm text-muted-foreground", className)}
    {...props}
  />
))
TableCaption.displayName = "TableCaption"

interface TableProps extends React.HTMLAttributes<HTMLTableElement> {
  containerOverflow?: "auto" | "visible"
}

export {
  Table,
  TableHeader,
  TableBody,
// oxlint-disable-next-line project/no-unused-module-exports -- Shadcn/Radix modules intentionally expose optional composition slots.
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
// oxlint-disable-next-line project/no-unused-module-exports -- Shadcn/Radix modules intentionally expose optional composition slots.
  TableCaption,
}
