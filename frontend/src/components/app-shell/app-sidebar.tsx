import { Suspense } from "react";

import { ProductMark } from "@/components/common/product-mark";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar";
import { PRODUCT } from "@/lib/product";
import { ORGANIZATION } from "@/mocks/organization";

import { ActiveSidebarNav, SidebarNavMenu } from "./sidebar-nav";
import { SignedInPerson } from "./signed-in-person";

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="gap-4 px-3 pt-5 pb-3">
        <div className="flex items-center gap-2.5 group-data-[collapsible=icon]:justify-center">
          <ProductMark className="group-data-[collapsible=icon]:size-8" />
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="text-lg leading-tight font-bold text-ink">{PRODUCT.name}</p>
            {/* Single organization (ADR 0008): its name, not a tenant switcher. */}
            <p className="text-[13px] leading-snug text-muted-foreground">{ORGANIZATION.name}</p>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent className="gap-2 px-1">
        {/* With cacheComponents, usePathname can suspend on dynamic routes. The
            fallback shows no areas until the route and the person are known. */}
        <Suspense fallback={<SidebarNavMenu pathname={null} roles={[]} />}>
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
