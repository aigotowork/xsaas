"use client"

import * as React from "react"
import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible"

/** @aiusage Compose Collapsible trigger/content for one disclosure; preserve its controlled or default open contract. */
function Collapsible({ ...props }: CollapsiblePrimitive.Root.Props) {
  return <CollapsiblePrimitive.Root {...props} />
}

/** @aiusage Compose Collapsible trigger/content for one disclosure; preserve its controlled or default open contract. */
const CollapsibleTrigger = React.forwardRef<
  React.ElementRef<typeof CollapsiblePrimitive.Trigger>,
  CollapsiblePrimitive.Trigger.Props
>(({ ...props }, ref) => (
  <CollapsiblePrimitive.Trigger ref={ref} {...props} />
))
CollapsibleTrigger.displayName = "CollapsibleTrigger"

/** @aiusage Compose Collapsible trigger/content for one disclosure; preserve its controlled or default open contract. */
const CollapsibleContent = CollapsiblePrimitive.Panel

export { Collapsible, CollapsibleTrigger, CollapsibleContent }
