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
import { APP_AREAS, HOME } from "@/lib/navigation";

const ITEMS = [HOME, ...APP_AREAS];

function isActive(pathname: string | null, href: string) {
  if (pathname === null) return false;
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** The navigation menu. `pathname` is null while the current route is unknown. */
export function SidebarNavMenu({ pathname }: { pathname: string | null }) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel>Areas</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  isActive={active}
                  tooltip={item.title}
                  render={<Link href={item.href} aria-current={active ? "page" : undefined} />}
                >
                  <item.icon />
                  <span>{item.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** The menu with the current page highlighted. */
export function ActiveSidebarNav() {
  return <SidebarNavMenu pathname={usePathname()} />;
}
