import * as React from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { NextIcon as ChevronRight, MoreActionsIcon as MoreHorizontal } from "@xsaas/ui/assets/families/icons/navigation.ts";

import { cn } from "@xsaas/ui/lib/utils.ts"

interface BreadcrumbProps extends React.ComponentPropsWithoutRef<"nav"> {
  "aria-label": string
  separator?: React.ReactNode
}

/** @aiusage Compose Breadcrumb list/items/links/current page; provide a translated aria-label and localized links/page labels. */
const Breadcrumb = React.forwardRef<
  HTMLElement,
  BreadcrumbProps
>(({ ...props }, ref) => <nav ref={ref} {...props} />)
Breadcrumb.displayName = "Breadcrumb"

/** @aiusage Compose Breadcrumb list/items/links/current page; callers supply localized links and page labels. */
const BreadcrumbList = React.forwardRef<
  HTMLOListElement,
  React.ComponentPropsWithoutRef<"ol">
>(({ className, ...props }, ref) => (
  <ol
    ref={ref}
    className={cn(
      "flex flex-wrap items-center gap-1.5 break-words text-sm text-muted-foreground sm:gap-2.5",
      className
    )}
    {...props}
  />
))
BreadcrumbList.displayName = "BreadcrumbList"

/** @aiusage Compose Breadcrumb list/items/links/current page; callers supply localized links and page labels. */
const BreadcrumbItem = React.forwardRef<
  HTMLLIElement,
  React.ComponentPropsWithoutRef<"li">
>(({ className, ...props }, ref) => (
  <li
    ref={ref}
    className={cn("inline-flex items-center gap-1.5", className)}
    {...props}
  />
))
BreadcrumbItem.displayName = "BreadcrumbItem"

/** @aiusage Compose Breadcrumb list/items/links/current page; callers supply localized links and page labels. */
const BreadcrumbLink = React.forwardRef<
  HTMLAnchorElement,
  useRender.ComponentProps<"a">
>(({ className, render, ...props }, ref) => {
  return useRender({
    defaultTagName: "a",
    ref,
    render,
    props: mergeProps<"a">(
      {
        className: cn("transition-colors hover:text-foreground", className),
      },
      props
    ),
  })
})
BreadcrumbLink.displayName = "BreadcrumbLink"

/** @aiusage Compose Breadcrumb list/items/links/current page; callers supply localized links and page labels. */
const BreadcrumbPage = React.forwardRef<
  HTMLSpanElement,
  React.ComponentPropsWithoutRef<"span">
>(({ className, ...props }, ref) => (
  <span
    ref={ref}
    role="link"
    aria-disabled="true"
    aria-current="page"
    className={cn("font-normal text-foreground", className)}
    {...props}
  />
))
BreadcrumbPage.displayName = "BreadcrumbPage"

/** @aiusage Compose Breadcrumb list/items/links/current page; callers supply localized links and page labels. */
const BreadcrumbSeparator = ({
  children,
  className,
  ...props
}: React.ComponentProps<"li">) => (
  <li
    role="presentation"
    aria-hidden="true"
    className={cn("[&>svg]:w-3.5 [&>svg]:h-3.5", className)}
    {...props}
  >
    {children ?? <ChevronRight />}
  </li>
)
BreadcrumbSeparator.displayName = "BreadcrumbSeparator"

interface BreadcrumbEllipsisProps extends React.ComponentProps<"span"> {
  label: string
}

/** @aiusage Provide a translated label for collapsed breadcrumb items; the icon is decorative and the label remains accessible. */
const BreadcrumbEllipsis = ({
  className,
  label,
  ...props
}: BreadcrumbEllipsisProps) => (
  <span
    className={cn("flex h-9 w-9 items-center justify-center", className)}
    {...props}
  >
    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
    <span className="sr-only">{label}</span>
  </span>
)
BreadcrumbEllipsis.displayName = "BreadcrumbElipssis"

export {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
// oxlint-disable-next-line project/no-unused-module-exports -- Shadcn/Radix modules intentionally expose optional composition slots.
  BreadcrumbEllipsis,
}
