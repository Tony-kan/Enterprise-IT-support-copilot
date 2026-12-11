import { Suspense } from "react";

import { ProductMark } from "@/components/common/product-mark";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar";
import { ORGANIZATION } from "@/mocks/organization";

import { ActiveSidebarNav, SidebarNavMenu } from "./sidebar-nav";
import { SignedInPerson } from "./signed-in-person";

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="gap-4 px-3 pt-5">
        <div className="flex items-center gap-2.5 group-data-[collapsible=icon]:justify-center">
          <ProductMark className="group-data-[collapsible=icon]:size-8" />
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="text-xl leading-tight font-bold text-ink">Relay</p>
            <p className="text-[13px] text-muted-foreground">IT Support Copilot</p>
          </div>
        </div>
        <div className="rounded-[10px] bg-background px-3 py-2 group-data-[collapsible=icon]:hidden">
          <p className="text-[13px] text-muted-foreground">Organization</p>
          <p className="text-[15px] leading-snug font-semibold text-ink">{ORGANIZATION.name}</p>
        </div>
      </SidebarHeader>
      <SidebarContent className="gap-2 px-1">
        {/* With cacheComponents, usePathname can suspend on dynamic routes. The
            fallback is the same menu without a highlighted item. */}
        <Suspense fallback={<SidebarNavMenu pathname={null} />}>
          <ActiveSidebarNav />
        </Suspense>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border px-3 py-3">
        <Suspense fallback={null}>
          <SignedInPerson />
        </Suspense>
      </SidebarFooter>
    </Sidebar>
  );
}
