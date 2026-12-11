"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { APP_AREAS, NAV_GROUPS, isAreaActive } from "@/lib/navigation";

/** The navigation menu, grouped by audience. `pathname` is null while the route is unknown. */
export function SidebarNavMenu({ pathname }: { pathname: string | null }) {
  return NAV_GROUPS.map((group) => (
    <SidebarGroup key={group.audience}>
      <SidebarGroupLabel className="text-[13px] font-normal text-muted-foreground">
        {group.label}
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-1">
          {APP_AREAS.filter((area) => area.audience === group.audience).map((area) => {
            const active = isAreaActive(pathname, area.href);
            return (
              <SidebarMenuItem key={area.href}>
                <SidebarMenuButton
                  isActive={active}
                  tooltip={area.title}
                  className="h-11 rounded-[10px] text-base [&_svg]:size-5 data-active:font-semibold data-active:shadow-nav"
                  render={<Link href={area.href} aria-current={active ? "page" : undefined} />}
                >
                  <area.icon aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{area.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
}

/** The menu with the current page highlighted. */
export function ActiveSidebarNav() {
  return <SidebarNavMenu pathname={usePathname()} />;
}
