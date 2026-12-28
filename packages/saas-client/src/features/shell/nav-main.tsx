"use client"
import { clientSidebarMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { NextIcon as ChevronRight } from "@xsaas/ui/assets/families/icons/navigation.ts";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@xsaas/ui/components/layout/collapsible.tsx"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@xsaas/ui/components/navigation/sidebar.tsx"
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx"
import { useMessages } from "@xsaas/i18n/client.ts"
import type { NavItem, NavMainItem } from "@xsaas/saas-client/features/shell/app-sidebar-data.ts"

type Props = {
  items: NavMainItem[]
}

/** @aiPurpose Render the workspace navigation tree and active destinations.
 * @aiUsage Supply sidebar items; overlay navigation waits for close completion. */
export function NavMain({
  items,
}: Props) {
  const { setOpenMobile } = useSidebar()
  const t = useMessages(clientSidebarMessages)

  // Translate a nav item title from its stable `titleKey`, falling back to the
  // English `title` from the data builder when the key is missing.
  const label = (item: Pick<NavItem, "title" | "titleKey">) =>
    item.titleKey ? t.format(`nav.${item.titleKey}`) : item.title

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{t.groups.platform()}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => {
          const itemLabel = label(item)

          // If there are no child items, render a direct link
          if (!item.items?.length) {
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  tooltip={itemLabel}
                  render={
                    <Link
                      href={item.url}
                      prefetch={false}
                      onClick={() => setOpenMobile(false)}
                    />
                  }
                >
                    {item.icon && <item.icon />}
                    <span>{itemLabel}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          }

          // Otherwise render the collapsible menu
          return (
            <Collapsible
              key={item.title}
              render={<SidebarMenuItem />}
              defaultOpen={item.isActive}
              className="group/collapsible"
            >
                <CollapsibleTrigger
                  render={<SidebarMenuButton tooltip={itemLabel} />}
                >
                    {item.icon && <item.icon />}
                    <span>{itemLabel}</span>
                    <ChevronRight className="ml-auto transition-transform duration-200 group-data-open/collapsible:rotate-90" />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <SidebarMenuSub>
                    {item.items?.map((subItem) => (
                      <SidebarMenuSubItem key={subItem.title}>
                        <SidebarMenuSubButton
                          render={
                            subItem.url.startsWith('/') ? (
                              <Link
                                href={subItem.url}
                                prefetch={false}
                                onClick={() => setOpenMobile(false)}
                              />
                            ) : (
                              <a
                                href={subItem.url}
                                onClick={() => setOpenMobile(false)}
                              />
                            )
                          }
                        >
                              <span>{label(subItem)}</span>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    ))}
                  </SidebarMenuSub>
                </CollapsibleContent>
            </Collapsible>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}
