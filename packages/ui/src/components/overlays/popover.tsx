"use client"

import * as React from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import { cn } from "@xsaas/ui/lib/utils.ts"

/** @aiusage Compose Popover trigger/content for compact contextual controls; keep focus and accessible trigger semantics. */
const Popover = PopoverPrimitive.Root

/** @aiusage Compose Popover trigger/content for compact contextual controls; keep focus and accessible trigger semantics. */
function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger {...props} />
}

/** @aiusage Compose Popover trigger/content for compact contextual controls; keep focus and accessible trigger semantics. */
const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Popup>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Popup> &
    Pick<
      PopoverPrimitive.Positioner.Props,
      "align" | "alignOffset" | "side" | "sideOffset"
    > & {
      onEscapeKeyDown?: (event: React.KeyboardEvent<HTMLDivElement>) => void
    }
>(
  (
    {
      className,
      align = "center",
      alignOffset = 0,
      side = "bottom",
      sideOffset = 4,
      onEscapeKeyDown,
      onKeyDown,
      ...props
    },
    ref
  ) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Positioner
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      className="isolate z-50"
    >
      <PopoverPrimitive.Popup
        ref={ref}
        className={cn(
          "z-50 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 origin-[--transform-origin]",
          className
        )}
        onKeyDown={(event) => {
          onKeyDown?.(event)
          if (event.key === "Escape") {
            onEscapeKeyDown?.(event)
          }
        }}
        {...props}
      />
    </PopoverPrimitive.Positioner>
  </PopoverPrimitive.Portal>
  )
)
PopoverContent.displayName = "PopoverContent"

export {
  // oxlint-disable-next-line project/no-unused-module-exports -- Keep the template's optional Base UI popover root composition API.
  Popover,
  // oxlint-disable-next-line project/no-unused-module-exports -- Keep the template's optional Base UI popover-trigger composition slot.
  PopoverTrigger,
  // oxlint-disable-next-line project/no-unused-module-exports -- Keep the template's optional Base UI popover-content composition slot.
  PopoverContent,
}
