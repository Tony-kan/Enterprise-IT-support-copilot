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
import { useCurrentUser } from "@/features/identity/use-current-user";
import { NAV_GROUPS, areasFor, isAreaActive } from "@/lib/navigation";
import type { Role } from "@/lib/roles";

/**
 * The navigation menu, grouped by audience, showing only the areas `roles`
 * allow. `pathname` is null while the route is unknown. A group with no
 * visible area is left out.
 */
export function SidebarNavMenu({ pathname, roles }: { pathname: string | null; roles: readonly Role[] }) {
  const visible = areasFor(roles);
  return NAV_GROUPS.filter((group) => visible.some((area) => area.audience === group.audience)).map((group) => (
    <SidebarGroup key={group.audience}>
      <SidebarGroupLabel className="text-[13px] font-normal text-muted-foreground">
        {group.label}
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-1">
          {visible.filter((area) => area.audience === group.audience).map((area) => {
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

/**
 * The menu for the signed-in person, with the current page highlighted. Until
 * their roles are known, and if they cannot be loaded, it shows no areas: the
 * page content explains why (AreaGate).
 */
export function ActiveSidebarNav() {
  const pathname = usePathname();
  const user = useCurrentUser();
  return <SidebarNavMenu pathname={pathname} roles={user.data?.roles ?? []} />;
}
